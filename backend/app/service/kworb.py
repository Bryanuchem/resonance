import json
import os
import re
import sqlite3
import threading
import time
from collections import Counter, OrderedDict, defaultdict
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from datetime import date, datetime, timezone
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from bs4 import BeautifulSoup

from app.schema.kworb import KworbArtist, KworbMonth, KworbPerformance, KworbRank, KworbYear
from app.service.spotify_releases import cached_dates, indexed_dates, spotify_release_index

BASE_URL = "https://kworb.net/spotify/"
RESULT_LIMIT = 10
DATA_DIRECTORY = Path(os.getenv(
    "RESONANCE_OBSERVATORY_DATA_DIR", str(Path(__file__).resolve().parents[3] / "data"),
))
CACHE_DIRECTORY = DATA_DIRECTORY / "kworb-chart"
CHART_CACHE_SECONDS = 24 * 60 * 60
CACHE_TTL = 900
CACHE_SIZE = 24
ID_PATTERN = r"[A-Za-z0-9]{22}"
ARTIST_LINK = re.compile(rf"/spotify/artist/({ID_PATTERN})_songs\.html$")
TRACK_LINK = re.compile(rf"/track/({ID_PATTERN})(?:\.html)?$")
ALBUM_LINK = re.compile(rf"/album/({ID_PATTERN})$")
CHART_ARTIST_LINK = re.compile(rf"/artist/{ID_PATTERN}\.html$")
SNAPSHOT_DATE = re.compile(r"Last updated:\s*(\d{4}/\d{2}/\d{2})")

# Checked against the exact https://open.spotify.com/track/<id> pages.
VERIFIED_RECORDING_CREDITS = {
    "3gWgSgth6vAsW54a9kqINf": ("Bad Bunny", "Drake"),
    "5beMc2eYiJfKowqq6GIFWV": ("OMAH LAY",),
    "0ectw8g5yRkC7GNsh6gP4h": ("OMAH LAY",),
    "2IhARxCm5lBKHgQvGw8RPo": ("OMAH LAY", "Justin Bieber"),
    "7MzPNlEPwAir9GXwhZsHSH": ("OMAH LAY",),
}


class KworbUnavailable(ValueError):
    pass


class KworbPages:
    def __init__(self):
        self.client = httpx.Client(base_url=BASE_URL, timeout=12)
        self.responses = OrderedDict()
        self.lock = threading.Lock()

    def load(self, page):
        with self.lock:
            cached = self.responses.get(page)
            if cached and time.monotonic() - cached[0] < CACHE_TTL:
                self.responses.move_to_end(page)
                return cached[1]
            response = self.client.get(page)
            if response.status_code == 404:
                return BeautifulSoup("", "html.parser")
            response.raise_for_status()
            document = BeautifulSoup(response.text, "html.parser")
            self.responses[page] = (time.monotonic(), document)
            self.responses.move_to_end(page)
            if len(self.responses) > CACHE_SIZE:
                self.responses.popitem(last=False)
            return document


pages = KworbPages()


def text(cell):
    return cell.get_text(" ", strip=True)


def number(cell):
    value = text(cell).replace(",", "")
    return int(value) if value.isascii() and value.isdecimal() else None


def parse_date(value):
    try:
        return date.fromisoformat(value.replace("/", "-"))
    except ValueError:
        return None


def rows(table):
    for row in table.find_all("tr"):
        cells = row.find_all("td", recursive=False)
        if cells:
            yield cells


def find_table(document, heading):
    return next(
        (table for table in document.find_all("table")
         if any(text(cell) == heading for cell in table.find_all("th"))),
        None,
    )


def required_table(document, heading):
    table = find_table(document, heading)
    if table is None:
        raise KworbUnavailable(f"Kworb did not return its {heading} table.")
    return table


def artist_index():
    document = pages.load("artists.html")
    index = {}
    for anchor in document.select("table a[href]"):
        match = ARTIST_LINK.search(urlsplit(anchor["href"]).path)
        if match:
            index[match[1]] = KworbArtist(id=match[1], name=text(anchor))
    if not index:
        raise KworbUnavailable("Kworb did not return its artist index.")
    return index


def catalogue_artist(identifier):
    if not re.fullmatch(ID_PATTERN, identifier):
        return None
    document = pages.load(f"artist/{identifier}_songs.html")
    if not document.title or find_table(document, "Song Title") is None:
        return None
    name, suffix, _ = text(document.title).partition(" - Spotify Top Songs")
    if not suffix or not name:
        return None
    artist = KworbArtist(id=identifier, name=name)
    with catalogue_directory() as db:
        db.execute("INSERT OR REPLACE INTO artists VALUES (?, ?)", (identifier, name))
    return artist


@contextmanager
def catalogue_directory():
    DATA_DIRECTORY.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DATA_DIRECTORY / "kworb-artists.sqlite3")) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS artists (id TEXT PRIMARY KEY, name TEXT)")
        yield db


def known_catalogues():
    with catalogue_directory() as db:
        return {
            identifier: KworbArtist(id=identifier, name=name)
            for identifier, name in db.execute("SELECT id, name FROM artists")
        }


def artist_slug(name):
    return re.sub(r"[^a-z0-9]", "", name.casefold())


def search_artists(term):
    query = term.casefold().strip()
    known = known_catalogues()
    artists = known | artist_index()
    matches = [artist for artist in artists.values() if query in artist.name.casefold()]
    slug = artist_slug(query)
    known_prefix = any(
        artist.id in known and artist.name.casefold().startswith(query) for artist in matches
    )
    if slug and not known_prefix and not any(artist_slug(artist.name) == slug for artist in matches):
        # The cross-platform artist page can link catalogues omitted by the ranking.
        directory = pages.load(f"https://kworb.net/itunes/artist/{slug}.html")
        for link in directory.select("a[href]"):
            match = ARTIST_LINK.fullmatch(urlsplit(link["href"]).path)
            if not match or text(link).casefold() != "spotify stats":
                continue
            artist = catalogue_artist(match[1])
            if artist and artist_slug(artist.name) == slug and artist not in matches:
                matches.append(artist)
            break
    return sorted(matches, key=lambda artist: (
        not artist.name.casefold().startswith(query), artist.name.casefold(), artist.id,
    ))[:20]


def normalized_name(value):
    return " ".join(value.replace("’", "'").split()).casefold()


def snapshot_ranks(document, heading, pattern):
    result = []
    for cells in rows(required_table(document, heading)):
        anchor = cells[0].find("a", href=True)
        match = pattern.search(urlsplit(anchor["href"]).path) if anchor else None
        if len(cells) < 3 or match is None:
            continue
        title = text(cells[0])
        streams = number(cells[1])
        if streams is not None:
            result.append(KworbRank(id=match[1], title=title, streams=streams, daily=number(cells[2])))
    return sorted(result, key=lambda row: (-row.streams, row.title))


def release_title(title):
    return re.sub(r"\s*\(feat\.[^()]+\)$", "", normalized_name(title))


def snapshot_date(document):
    match = SNAPSHOT_DATE.search(document.get_text(" ", strip=True))
    return parse_date(match[1]) if match else None


def published_artists(document):
    marker = document.find(string=re.compile(r"^\s*Artists?:\s*$"))
    artists = []
    for element in marker.next_siblings if marker is not None else ():
        if getattr(element, "name", None) == "br":
            break
        if getattr(element, "name", None) == "a" and CHART_ARTIST_LINK.search(element.get("href", "")):
            artists.append(text(element))
    return list(dict.fromkeys(artists))


@lru_cache(maxsize=1024)
def song_artists(identifier):
    if identifier in VERIFIED_RECORDING_CREDITS:
        return list(VERIFIED_RECORDING_CREDITS[identifier])
    return published_artists(pages.load(f"track/{identifier}.html"))


def chart_catalogue_titles(artist):
    try:
        document = pages.load(f"artist/{artist.id}_songs.html")
        songs = snapshot_ranks(document, "Song Title", TRACK_LINK)
    except (httpx.HTTPError, KworbUnavailable):
        return {}, {}

    by_name = defaultdict(set)
    for song in songs:
        by_name[release_title(song.title.lstrip("* "))].add(song.title)
    unambiguous = {name: next(iter(titles)) for name, titles in by_name.items() if len(titles) == 1}
    return {song.id: song.title for song in songs}, unambiguous


def rank_by_daily_streams(entries):
    return sorted(entries, key=lambda row: (
        row.daily is None, -(row.daily or 0), -row.streams, row.title, row.id,
    ))


def snapshot(
    artist, release_year, *, index_releases=False, token=None, sort_by="cumulative", song_limit=RESULT_LIMIT,
):
    songs_document = pages.load(f"artist/{artist.id}_songs.html")
    songs = snapshot_ranks(songs_document, "Song Title", TRACK_LINK)
    daily = total = lead = solo = feature = None
    albums = []
    albums_as_of = None
    undated_tracks = None
    release_tracks_total = release_tracks_pending = None
    release_retry_at = None
    if index_releases or release_year is not None:
        track_ids = {song.id for song in songs}
        dates = (
            cached_dates(DATA_DIRECTORY / "spotify-recording-releases", track_ids)
            if token else indexed_dates(DATA_DIRECTORY, track_ids)
        )
        release_tracks_total = len(track_ids)
        if index_releases and token:
            release_tracks_pending = spotify_release_index.pending_count(
                DATA_DIRECTORY, track_ids, dates, token,
            )
        undated_tracks = len(track_ids - dates.keys())
        if token and undated_tracks:
            retry_at = spotify_release_index.retry_at(DATA_DIRECTORY)
            if retry_at:
                release_retry_at = datetime.fromtimestamp(retry_at, tz=timezone.utc)
    if release_year is not None:
        songs = [
            song.model_copy(update={"release_date": dates[song.id]})
            for song in songs
            if song.id in dates and dates[song.id][:4] == str(release_year)
        ]
        if songs:
            lead = sum(song.streams for song in songs if not song.title.startswith("*"))
            feature = sum(song.streams for song in songs if song.title.startswith("*"))
            total = lead + feature
            if all(song.daily is not None for song in songs):
                daily = sum(song.daily for song in songs)
    else:
        summary = required_table(songs_document, "As lead")
        totals = {
            text(cells[0]): number(cells[1])
            for cells in rows(summary) if len(cells) > 1
        }
        total, daily = totals.get("Streams"), totals.get("Daily")
        stream_row = next(
            (cells for cells in rows(summary)
             if len(cells) >= 5 and text(cells[0]) == "Streams"),
            None,
        )
        if stream_row:
            lead, feature = number(stream_row[2]), number(stream_row[4])
            headers = [text(cell) for cell in summary.find("tr").find_all(["th", "td"])]
            if "Solo" in headers:
                solo_column = headers.index("Solo")
                if solo_column < len(stream_row):
                    solo = number(stream_row[solo_column])
        albums_document = pages.load(f"artist/{artist.id}_albums.html")
        if find_table(albums_document, "Album Title") is not None:
            albums = snapshot_ranks(albums_document, "Album Title", ALBUM_LINK)
            albums_as_of = snapshot_date(albums_document)

    if sort_by == "daily":
        songs = rank_by_daily_streams(songs)
        albums = rank_by_daily_streams(albums)

    return KworbPerformance(
        artist=artist, streams=total, daily=daily, songs_as_of=snapshot_date(songs_document),
        albums_as_of=albums_as_of, songs=songs[:song_limit], albums=albums[:RESULT_LIMIT],
        trend=[],
        observed_tracks=len(songs), undated_tracks=undated_tracks,
        release_indexing=bool(release_tracks_pending and release_retry_at is None),
        release_tracks_total=release_tracks_total, release_tracks_pending=release_tracks_pending,
        release_retry_at=release_retry_at,
        release_cross_editions=bool(token),
        release_reconnect=bool(token and undated_tracks and spotify_release_index.needs_reconnection(token)),
        lead_streams=lead, solo_streams=solo, feature_streams=feature,
    )


def chart_candidates(artist, market):
    table = required_table(pages.load(f"artist/{artist.id}.html"), "Peak Date")
    headers = [text(cell) for cell in table.find_all("th")]
    if market not in headers:
        return {}
    market_column = headers.index(market)
    results = {}
    for cells in rows(table):
        if len(cells) <= market_column or number(cells[market_column]) is None:
            continue
        anchor = cells[1].find("a", href=True)
        match = TRACK_LINK.search(urlsplit(anchor["href"]).path) if anchor else None
        if match:
            results[match[1]] = text(cells[1])
    return results


def chart_dates(document, market, start, end, frequency):
    tables = [table for table in document.find_all("table") if table.find("th", string="Date")]
    if len(tables) != 2:
        raise KworbUnavailable("Kworb did not return its weekly and daily chart tables.")
    table = tables[0 if frequency == "weekly" else 1]
    headers = [text(cell) for cell in table.find_all("th")]
    if market not in headers:
        return
    column = headers.index(market)
    for cells in rows(table):
        if len(cells) <= column:
            continue
        day = parse_date(text(cells[0]))
        if day is None or day < start or day > end:
            continue
        stream_cell = cells[column].select_one(".s")
        streams = number(stream_cell) if stream_cell else None
        if streams is not None:
            yield day, streams


class ChartIndex:
    def __init__(self):
        self.worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="kworb-chart")
        self.jobs = {}
        self.lock = threading.Lock()

    def path(self, identifier, market, frequency):
        return CACHE_DIRECTORY / f"{identifier}-{market}-{frequency}.json"

    def collect(self, identifiers, market, frequency):
        CACHE_DIRECTORY.mkdir(parents=True, exist_ok=True)
        failures = 0
        for identifier in identifiers:
            path = self.path(identifier, market, frequency)
            if path.exists() and time.time() - path.stat().st_mtime < CHART_CACHE_SECONDS:
                continue
            try:
                track = pages.load(f"track/{identifier}.html")
                observed = chart_dates(track, market, date.min, date.max, frequency)
                records = [(day.isoformat(), streams) for day, streams in observed]
                temporary = path.with_suffix(".tmp")
                temporary.write_text(json.dumps(records), encoding="utf-8")
                temporary.replace(path)
            except (httpx.HTTPError, KworbUnavailable, OSError):
                failures += 1
                if failures >= 3:
                    break
            time.sleep(0.5)

    def status(self, artist_id, identifiers, market, frequency):
        key = (artist_id, market, frequency)
        with self.lock:
            job = self.jobs.get(key)
            if job is None or (job.done() and time.monotonic() - job.finished_at > 300):
                if all(
                    (path := self.path(identifier, market, frequency)).exists()
                    and time.time() - path.stat().st_mtime < CHART_CACHE_SECONDS
                    for identifier in identifiers
                ):
                    return False
                job = self.worker.submit(self.collect, identifiers, market, frequency)
                job.finished_at = float("inf")
                job.add_done_callback(lambda result: setattr(result, "finished_at", time.monotonic()))
                self.jobs[key] = job
            return not job.done()


chart_index = ChartIndex()


def chart_history(artist, market, start, end, frequency):
    trend = Counter()
    songs = []
    yearly_songs = defaultdict(list)
    credits = Counter()
    observed_dates = set()
    candidates = chart_candidates(artist, market)
    indexing = chart_index.status(artist.id, candidates, market, frequency)
    indexed = 0
    first_day, last_day = start.isoformat(), end.isoformat()
    for identifier, title in candidates.items():
        path = chart_index.path(identifier, market, frequency)
        if not path.exists():
            continue
        records = json.loads(path.read_text(encoding="utf-8"))
        indexed += 1
        observations = [
            (date.fromisoformat(day), streams) for day, streams in records
            if first_day <= day <= last_day
        ]
        credit = "feature" if title.startswith("*") else "lead"
        song_years = Counter()
        for day, value in observations:
            observed_dates.add(day)
            trend[day.replace(day=1)] += value
            song_years[day.year] += value
        if song_years:
            total = sum(song_years.values())
            credits[credit] += total
            song = KworbRank(id=identifier, title=title, streams=total, credit=credit)
            songs.append(song)
            for year, streams in song_years.items():
                yearly_songs[year].append(song.model_copy(update={"streams": streams}))

    by_id, by_name = chart_catalogue_titles(artist) if songs and not indexing else ({}, {})

    def display_ranks(entries):
        return [
            song.model_copy(update={"title": by_id.get(
                song.id, by_name.get(release_title(song.title.lstrip("* ")), song.title),
            )})
            for song in rank_songs(entries)
        ]

    result = KworbPerformance(
        artist=artist, streams=sum(trend.values()) if trend else None,
        chart_tracks=len(candidates), chart_indexed=indexed,
        chart_failed=0 if indexing else len(candidates) - indexed,
        songs=display_ranks(songs), albums=[],
        trend=[KworbMonth(month=month, streams=value) for month, value in sorted(trend.items())],
        observed_tracks=len(songs), lead_streams=credits["lead"], feature_streams=credits["feature"],
        observed_chart_dates=len(observed_dates),
        years=[
            KworbYear(year=year, streams=sum(song.streams for song in entries), songs=display_ranks(entries))
            for year, entries in sorted(yearly_songs.items())
        ],
    )
    return result, indexing


def rank_songs(songs):
    return sorted(songs, key=lambda song: (-song.streams, song.title, song.id))[:RESULT_LIMIT]
