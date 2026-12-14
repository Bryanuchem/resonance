import time
from dataclasses import replace
from datetime import date

import httpx
import pytest
from bs4 import BeautifulSoup
from fastapi.testclient import TestClient

from app.api import kworb as kworb_api
from app.main import app
from app.service import kworb
from app.service import spotify_releases
from app.service import stream_history
from app.service.listening_room import PlaybackCommandError


@pytest.fixture(autouse=True)
def isolate_observatory(monkeypatch, tmp_path):
    config = replace(kworb_api.settings, observatory_live_providers=False)
    monkeypatch.setattr(kworb_api, "settings", config)
    monkeypatch.setattr(kworb, "DATA_DIRECTORY", tmp_path)
    monkeypatch.setattr(stream_history, "HISTORY_FILE", tmp_path / "historical-streams.csv")


def test_demo_sources_work_without_a_provider_and_never_forward_demo_ids(monkeypatch):
    client = TestClient(app, base_url="http://localhost")
    endpoint = "/api/observatory/kworb"
    sources = client.get(f"{endpoint}/sources").json()
    assert sources["snapshot"] == sources["history"] == "fictional"
    assert [item["name"] for item in sources["examples"][:2]] == ["Morrowfield", "Hollow Coast"]

    config = replace(kworb_api.settings, observatory_live_providers=True)
    monkeypatch.setattr(kworb_api, "settings", config)
    monkeypatch.setattr(kworb, "song_artists", lambda _: pytest.fail("Demo ID reached an external lookup."))
    response = client.get(f"{endpoint}/song-artists", params={"track": "Demo" + "0" * 18})
    assert response.json() == ["Morrowfield"]


def test_freq_and_market_observations_keep_chart_periods_separate():
    sample = BeautifulSoup("""
        <table><tr><th>Date</th><th>NG</th><th>Global</th></tr>
        <tr><td>2023/04/06</td><td><span class="s">1,032</span></td><td>--</td></tr>
        <tr><td>2023/04/13</td><td><span class="s">539</span></td><td>--</td></tr></table>
        <table><tr><th>Date</th><th>NG</th><th>Global</th></tr>
        <tr><td>2023/04/06</td><td><span class="s">70</span></td><td>--</td></tr></table>
    """, "html.parser")
    start = date(2023, 4, 1)
    end = date(2023, 4, 8)
    assert list(kworb.chart_dates(sample, "NG", start, end, "weekly")) == [(date(2023, 4, 6), 1032)]
    assert list(kworb.chart_dates(sample, "NG", start, end, "daily")) == [(date(2023, 4, 6), 70)]
    assert not list(kworb.chart_dates(sample, "Global", start, end, "weekly"))


def test_snapshot_release_filter_joins_by_id_and_uses_earliest_verified_date(tmp_path, monkeypatch):
    sample = BeautifulSoup("""
        <table><tr><th>Song Title</th><th>Streams</th><th>Daily</th></tr>
        <tr><td><a href="https://open.spotify.com/track/0000000000000000000001">Title (feat. A)</a></td>
        <td>2,000</td><td>3</td></tr>
        <tr><td><a href="https://open.spotify.com/track/0000000000000000000002">Title (feat. A) - Remix</a></td>
        <td>700</td><td>999</td></tr>
        <tr><td>* <a href="https://open.spotify.com/track/0000000000000000000003">Another</a></td>
        <td>300</td><td>4</td></tr></table>
    """, "html.parser")
    (tmp_path / "spotify-release-dates.json").write_text(
        '{"0000000000000000000001": {"single": "2026-01-01", "album": "2027-01-01"},'
        ' "0000000000000000000003": {"album": "2026-02-01"}}',
        encoding="utf-8",
    )
    monkeypatch.setattr(kworb, "DATA_DIRECTORY", tmp_path)
    monkeypatch.setattr(kworb.pages, "load", lambda _: sample)
    result = kworb.snapshot(kworb.KworbArtist(id="artist", name="Artist"), 2026)
    assert [(row.streams, row.release_date) for row in result.songs] == [
        (2000, "2026-01-01"),
        (300, "2026-02-01"),
    ]
    assert result.undated_tracks == 1
    assert result.streams == 2300

    daily = kworb.snapshot(result.artist, 2026, sort_by="daily", song_limit=1)
    assert [(row.streams, row.daily) for row in daily.songs] == [(300, 4)]
    all_songs = kworb.snapshot(result.artist, 2026, sort_by="daily", song_limit=None)
    assert [row.streams for row in all_songs.songs] == [300, 2000]
    assert daily.streams == result.streams
    assert daily.daily == 7
    assert daily.solo_streams is None


def test_snapshot_reads_solo_streams_from_the_summary(monkeypatch):
    sample = BeautifulSoup("""
        <table><tr><td></td><th>Total</th><th>As lead</th><th>Solo</th><th>As feature (*)</th></tr>
        <tr><td>Streams</td><td>1000</td><td>750</td><td>400</td><td>250</td></tr></table>
        <table><tr><th>Song Title</th><th>Streams</th><th>Daily</th></tr></table>
    """, "html.parser")
    monkeypatch.setattr(kworb.pages, "load", lambda _: sample)

    result = kworb.snapshot(kworb.KworbArtist(id="artist", name="Artist"), None)
    assert (result.streams, result.lead_streams, result.solo_streams, result.feature_streams) == (
        1000, 750, 400, 250,
    )


@pytest.mark.parametrize(("name", "prefix"), [("Kidd Carder", "Kidd c"), ("Johnny Drille", "johnny dr")])
def test_verified_catalogues_remain_searchable_by_prefix(monkeypatch, name, prefix):
    identifier = "a" * 22
    page = BeautifulSoup(f"""
        <title>{name} - Spotify Top Songs</title>
        <table><tr><th>Song Title</th></tr></table>
    """, "html.parser")
    monkeypatch.setattr(kworb.pages, "load", lambda _: page)
    artist = kworb.catalogue_artist(identifier)
    assert artist.name == name
    monkeypatch.setattr(kworb, "artist_index", lambda: {})
    monkeypatch.setattr(kworb.pages, "load", lambda _: pytest.fail("Unexpected directory lookup"))
    assert kworb.search_artists(prefix) == [artist]


def test_missing_kworb_credits_use_the_exact_spotify_recording(monkeypatch):
    track = "116H0KvKr2Zl4RPuVBruDO"
    monkeypatch.setattr(kworb_api, "settings", replace(kworb_api.settings, observatory_live_providers=True))
    monkeypatch.setattr(kworb, "song_artists", lambda _: [])
    monkeypatch.setattr(kworb.spotify_release_index, "retry_at", lambda _: None)

    async def track_metadata(session_id, method, path):
        assert (session_id, method, path) == ("fixture", "GET", f"/tracks/{track}")
        return {"artists": [{"name": "Bad Bunny"}, {"name": "Drake"}]}

    monkeypatch.setattr(kworb_api, "music_request", track_metadata)
    client = TestClient(app, base_url="http://localhost", cookies={kworb_api.SESSION_COOKIE: "fixture"})
    response = client.get("/api/observatory/kworb/song-artists", params={"track": track})
    assert response.json() == ["Bad Bunny", "Drake"]


def test_spotify_artist_search_returns_only_available_kworb_catalogues(monkeypatch):
    kidd = kworb.KworbArtist(id="3XpBO9TZxfQtfKXg8guWYI", name="Kidd Carder")
    missing_id = "0" * 22
    monkeypatch.setattr(kworb_api, "settings", replace(kworb_api.settings, observatory_live_providers=True))
    monkeypatch.setattr(kworb, "search_artists", lambda _: [])
    monkeypatch.setattr(kworb, "catalogue_artist", lambda identifier: kidd if identifier == kidd.id else None)
    monkeypatch.setattr(kworb.spotify_release_index, "retry_at", lambda _: None)
    searches = []

    async def spotify_search(session_id, method, path, *, params):
        searches.append((session_id, method, path, params))
        return {"artists": {"items": [{"id": kidd.id}, {"id": missing_id}]}}

    monkeypatch.setattr(kworb_api, "music_request", spotify_search)
    client = TestClient(app, base_url="http://localhost", cookies={kworb_api.SESSION_COOKIE: "fixture"})
    endpoint = "/api/observatory/kworb/artists"
    response = client.get(endpoint, params={"q": "kidd c"})
    assert response.json() == [kidd.model_dump()]
    assert searches == [("fixture", "GET", "/search", {"q": "kidd c", "type": "artist", "limit": 5})]

    monkeypatch.setattr(kworb.spotify_release_index, "retry_at", lambda _: 1.0)
    assert client.get(endpoint, params={"q": "kidd c"}).status_code == 429
    link = f"https://open.spotify.com/artist/{kidd.id}"
    assert client.get(endpoint, params={"q": link}).json() == [kidd.model_dump()]
    localized = f"https://open.spotify.com/intl-fr/artist/{kidd.id}?si={'x' * 100}"
    assert client.get(endpoint, params={"q": localized}).json() == [kidd.model_dump()]
    assert client.get(endpoint, params={"q": f"spotify:artist:{kidd.id}"}).json() == [kidd.model_dump()]
    assert client.get(endpoint, params={"q": link.replace("/artist/", "/track/")}).status_code == 400
    assert len(searches) == 1


@pytest.mark.parametrize("status", [401, 429, 502])
def test_spotify_search_propagates_provider_error_and_retry_delay(monkeypatch, status):
    config = replace(kworb_api.settings, observatory_live_providers=True)
    monkeypatch.setattr(kworb_api, "settings", config)
    monkeypatch.setattr(kworb, "search_artists", lambda _: [])
    monkeypatch.setattr(kworb.spotify_release_index, "retry_at", lambda _: None)

    async def unavailable(*args, **kwargs):
        raise PlaybackCommandError(status, "Lookup paused.", 27 if status == 429 else None)

    monkeypatch.setattr(kworb_api, "music_request", unavailable)
    client = TestClient(app, base_url="http://localhost", cookies={kworb_api.SESSION_COOKIE: "test"})
    response = client.get("/api/observatory/kworb/artists?q=example")
    assert response.status_code == status
    assert "Lookup paused." in response.json()["detail"]
    assert response.headers.get("Retry-After") == ("27" if status == 429 else None)


def test_unverifiable_catalogue_does_not_appear_as_no_matches(monkeypatch):
    config = replace(kworb_api.settings, observatory_live_providers=True)
    monkeypatch.setattr(kworb_api, "settings", config)
    monkeypatch.setattr(kworb, "search_artists", lambda _: [])
    monkeypatch.setattr(kworb.spotify_release_index, "retry_at", lambda _: None)
    checked = []

    async def candidates(*args, **kwargs):
        return {"artists": {"items": [None, {"id": "?"}, {"id": "1" * 22}, {"id": "1" * 22}]}}

    def unavailable(identifier):
        checked.append(identifier)
        raise kworb.KworbUnavailable("Service unavailable.")

    monkeypatch.setattr(kworb_api, "music_request", candidates)
    monkeypatch.setattr(kworb, "catalogue_artist", unavailable)
    client = TestClient(app, base_url="http://localhost", cookies={kworb_api.SESSION_COOKIE: "test"})
    response = client.get("/api/observatory/kworb/artists?q=example")
    assert response.status_code == 502
    assert checked == ["1" * 22]


def test_snapshot_and_chart_reject_filters_for_other_metrics():
    client = TestClient(app, base_url="http://localhost")
    endpoint = "/api/observatory/kworb/comparison?artist=0000000000000000000001"
    assert client.get(f"{endpoint}&start=2023-01-01").status_code == 400
    assert client.get(f"{endpoint}&view=chart&start=2023-01-01&end=2023-12-31&release_year=2022").status_code == 400
    assert client.get(f"{endpoint}&view=chart&start=2023-01-01&end=2023-12-31").status_code == 403


def test_fictional_catalogue_comparisons_need_no_provider(monkeypatch):
    def forbidden():
        raise AssertionError("The fictional demo contacted Kworb.")

    monkeypatch.setattr(kworb, "artist_index", forbidden)
    client = TestClient(app, base_url="http://localhost")
    endpoint = "/api/observatory/kworb/comparison"
    params = [("artist", f"demo-observatory-{index}") for index in range(6)]
    response = client.get(endpoint, params=params).json()
    assert response["source"] == "fictional"
    assert len(response["artists"]) == 6
    assert all(len(artist["songs"]) == 4 and len(artist["albums"]) == 1 for artist in response["artists"])
    filtered = client.get(endpoint, params=[params[0], ("release_year", 2024)]).json()["artists"][0]
    assert [song["release_date"] for song in filtered["songs"]] == ["2024-06", "2024-10-15"]
    assert filtered["undated_tracks"] == 1
    assert filtered["albums"] == []
    assert len(response["artists"][0]["trend"]) == 12
    assert len(response["artists"][1]["trend"]) == 11
    assert 0 < filtered["trend"][0]["streams"] < response["artists"][0]["trend"][0]["streams"]

    ranked = client.get(endpoint, params=[
        *params[:2], ("release_year", 2024), ("sort_by", "daily"),
    ]).json()["artists"]
    assert len(ranked) == 2
    assert ranked[0]["trend"] == filtered["trend"]
    for result in ranked:
        assert [song["release_date"] for song in result["songs"]] == ["2024-10-15", "2024-06"]
        assert result["songs"][0]["daily"] > result["songs"][1]["daily"]
        assert result["daily"] == sum(song["daily"] for song in result["songs"])


def test_corrupt_release_cache_and_invalid_dates_are_ignored(tmp_path):
    path = tmp_path / "spotify-release-dates.json"
    path.write_text("{", encoding="utf-8")
    assert spotify_releases.release_dates(tmp_path) == {}
    path.write_text('{"track": {"bad": "2024-14", "valid": "2024"}}', encoding="utf-8")
    assert spotify_releases.release_dates(tmp_path) == {"track": "2024"}


def test_unfiltered_snapshot_indexes_new_artist_for_later_year_filter(tmp_path, monkeypatch):
    track_id = "0000000000000000000001"
    sample = BeautifulSoup(f"""
        <table><tr><th>Song Title</th><th>Streams</th><th>Daily</th></tr>
        <tr><td><a href="https://open.spotify.com/track/{track_id}">New song</a></td>
        <td>42</td><td>3</td></tr></table>
        <table><tr><th>As lead</th></tr><tr><td>Streams</td><td>42</td></tr></table>
    """, "html.parser")
    index = spotify_releases.SpotifyReleaseIndex()
    monkeypatch.setattr(kworb, "DATA_DIRECTORY", tmp_path)
    monkeypatch.setattr(kworb, "spotify_release_index", index)
    monkeypatch.setattr(kworb.pages, "load", lambda _: sample)
    calls = []

    def lookup(_client, identifier, _token):
        calls.append(identifier)
        return "2026-03"

    monkeypatch.setattr(spotify_releases, "recording_release_date", lookup)
    artist = kworb.KworbArtist(id="artist", name="Artist")
    try:
        initial = kworb.snapshot(artist, None, index_releases=True, token="test-token")
        assert initial.release_indexing
        assert (initial.release_tracks_total, initial.release_tracks_pending) == (1, 1)
        assert initial.streams == 42
    finally:
        index.worker.shutdown()
        index.recording_client.close()

    filtered = kworb.snapshot(artist, 2026, index_releases=True, token="test-token")
    assert not filtered.release_indexing
    assert (filtered.release_tracks_total, filtered.release_tracks_pending) == (1, 0)
    assert filtered.songs[0].release_date == "2026-03"
    assert calls == [track_id]


def test_recording_search_uses_earliest_matching_isrc_across_pages():
    def edition(isrc, released):
        return {"id": "track", "external_ids": {"isrc": isrc}, "album": {"release_date": released}}

    def response(request):
        if request.url.path.startswith("/v1/tracks/"):
            return httpx.Response(200, json=edition("USRC12302300", "2024-06-06"))

        assert request.url.params["q"] == "isrc:USRC12302300"
        if request.url.params["offset"] == "0":
            items = [edition("unrelated", "2020-01-01")]
            next_page = True
        else:
            items = [edition("USRC12302300", "2023")]
            next_page = None
        return httpx.Response(200, json={"tracks": {"items": items, "next": next_page}})

    with httpx.Client(transport=httpx.MockTransport(response)) as client:
        assert spotify_releases.recording_release_date(client, "track", "test-token") == "2023"


def test_recording_metadata_retries_temporary_rate_limit(monkeypatch):
    responses = iter([
        httpx.Response(429, headers={"Retry-After": "2"}),
        httpx.Response(200, json={"id": "track"}),
    ])
    monkeypatch.setattr(spotify_releases.time, "sleep", lambda _: None)

    with httpx.Client(transport=httpx.MockTransport(lambda _: next(responses))) as client:
        assert spotify_releases.recording_json(client, "https://api.spotify.com/v1/tracks/track") == {"id": "track"}


@pytest.mark.parametrize("payload", [
    {"id": "different-track", "external_ids": {"isrc": "USRC12302300"}},
    {"id": "track", "external_ids": {}},
])
def test_unverified_recording_identity_skips_edition_search(payload):
    def response(request):
        assert request.url.path == "/v1/tracks/track"
        return httpx.Response(200, json=payload)

    with httpx.Client(transport=httpx.MockTransport(response)) as client:
        assert spotify_releases.recording_release_date(client, "track", "test-token") is None


def test_recording_index_respects_saved_spotify_cooldown(tmp_path):
    cache = tmp_path / "spotify-recording-releases"
    cache.mkdir()
    retry_at = time.time() + 3600
    (cache / ".retry-until").write_text(str(retry_at), encoding="utf-8")
    index = spotify_releases.SpotifyReleaseIndex()
    try:
        assert index.pending_count(tmp_path, {"track"}, {}, "test-token") == 1
        assert index.retry_at(tmp_path) == retry_at
        assert not index.pending
    finally:
        index.worker.shutdown()
        index.recording_client.close()


def test_chart_totals_include_tracks_beyond_the_first_three(tmp_path, monkeypatch):
    artist = kworb.KworbArtist(id="artist", name="Artist")
    tracks = {str(index): f"Song {index}" for index in range(1, 5)}
    tracks["5"] = "* Song 5"
    monkeypatch.setattr(kworb, "CACHE_DIRECTORY", tmp_path)
    monkeypatch.setattr(kworb, "chart_candidates", lambda *_: tracks)
    monkeypatch.setattr(kworb, "chart_catalogue_titles", lambda *_: ({}, {}))
    for track in tracks:
        path = kworb.chart_index.path(track, "Global", "weekly")
        path.write_text(f'[["2023-01-05",{track}],["2024-01-04",100]]', encoding="utf-8")

    result, indexing = kworb.chart_history(
        artist, "Global", date(2023, 1, 1), date(2023, 12, 31), "weekly",
    )
    assert not indexing
    assert result.chart_indexed == result.chart_tracks == 5
    assert result.streams == 15
    assert result.observed_tracks == 5
    assert result.observed_chart_dates == 1
    assert (result.lead_streams, result.feature_streams) == (10, 5)
    assert [song.streams for song in result.songs] == [5, 4, 3, 2, 1]
    assert result.songs[0].credit == "feature"
    assert [(entry.year, entry.streams) for entry in result.years] == [(2023, 15)]

    result, indexing = kworb.chart_history(
        artist, "Global", date(2023, 1, 1), date(2024, 12, 31), "weekly",
    )
    assert not indexing
    assert [(entry.year, entry.streams) for entry in result.years] == [(2023, 15), (2024, 500)]
    assert result.years[1].songs[0].streams == 100
    assert result.observed_chart_dates == 2


def test_published_credits_are_taken_from_the_artists_line_only():
    sample = BeautifulSoup("""
        <div>Title: DIE TRYING<br>
        Artists: <a href="../artist/0000000000000000000001.html">PARTYNEXTDOOR</a>,
        <a href="../artist/0000000000000000000002.html">Drake</a>,
        <a href="../artist/0000000000000000000003.html">Yebba</a><br>
        <a href="../artist/0000000000000000000004.html">Unrelated artist</a></div>
    """, "html.parser")
    assert kworb.published_artists(sample) == ["PARTYNEXTDOOR", "Drake", "Yebba"]

    solo = BeautifulSoup("""
        <div>Title: Family Matters<br>
        Artist: <a href="../artist/0000000000000000000001.html">Drake</a><br>
        <a href="../artist/0000000000000000000002.html">Unrelated artist</a></div>
    """, "html.parser")
    assert kworb.published_artists(solo) == ["Drake"]


def test_imported_history_ranks_songs_and_albums_with_independent_filters(tmp_path, monkeypatch):
    source = tmp_path / "stream-history.csv"
    source.write_text(
        "date,artist_id,item_type,item_id,title,streams,release_year\n"
        "2023-01-01,artist,song,one,First,25,2022\n"
        "2023-01-02,artist,song,one,First,30,2022\n"
        "2023-01-03,artist,song,two,Second,100,2023\n"
        "2023-01-01,artist,album,album,Album,70,2022\n"
        "2024-01-01,artist,album,album,Album,80,2022\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(stream_history, "HISTORY_FILE", source)
    results = stream_history.historical_streams(
        [kworb.KworbArtist(id="artist", name="Artist")],
        date(2023, 1, 1), date(2023, 12, 31), 2022,
    )
    assert results[0].streams == results[0].songs[0].streams == 55
    assert results[0].albums[0].streams == 70


def test_imported_history_rejects_duplicates_outside_selected_range(tmp_path, monkeypatch):
    source = tmp_path / "stream-history.csv"
    row = "2021-01-01,artist,song,one,First,25,2020\n"
    source.write_text(
        "date,artist_id,item_type,item_id,title,streams,release_year\n" + row * 2,
        encoding="utf-8",
    )
    monkeypatch.setattr(stream_history, "HISTORY_FILE", source)
    with pytest.raises(ValueError, match="duplicate item dates"):
        stream_history.historical_streams(
            [kworb.KworbArtist(id="artist", name="Artist")],
            date(2023, 1, 1), date(2023, 12, 31), 2022,
        )


def test_history_view_uses_fictional_months_until_a_csv_exists(tmp_path, monkeypatch):
    source = tmp_path / "stream-history.csv"
    monkeypatch.setattr(stream_history, "HISTORY_FILE", source)
    client = TestClient(app, base_url="http://localhost")
    year = date.today().year - 1
    root = "/api/observatory/kworb"
    search = client.get(f"{root}/artists", params={"q": "Hollow", "view": "history"})
    assert search.json()[0]["name"] == "Hollow Coast"

    params = [
        ("artist", "demo-observatory-0"), ("artist", "demo-observatory-1"),
        ("view", "history"), ("start", f"{year}-04-01"), ("end", f"{year}-06-30"),
        ("release_year", "2023"),
    ]
    result = client.get(f"{root}/comparison", params=params).json()
    assert result["source"] == "fictional"
    assert len(result["artists"][0]["trend"]) == 3
    assert [point["month"] for point in result["artists"][1]["trend"]] == [
        f"{year}-04-01", f"{year}-06-01",
    ]
    assert [song["title"] for song in result["artists"][0]["songs"]] == ["Paper Moons"]

    source.write_text(
        "date,artist_id,item_type,item_id,title,streams,release_year\n"
        f"{year}-04-01,demo-observatory-0,song,local-id,Local song,42,2023\n",
        encoding="utf-8",
    )
    result = client.get(f"{root}/comparison", params=params).json()
    assert result["source"] == "local"
    assert [artist["streams"] for artist in result["artists"]] == [42]
