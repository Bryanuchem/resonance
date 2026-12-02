from datetime import date

from bs4 import BeautifulSoup
from fastapi.testclient import TestClient

from app.main import app
from app.service import kworb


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


def test_release_lookup_does_not_include_a_remix_or_feature_credit():
    sample = BeautifulSoup("""
        <table><tr><th>Song Title</th><th>Streams</th><th>Daily</th></tr>
        <tr><td><a href="https://open.spotify.com/track/0000000000000000000001">Title (feat. A)</a></td>
        <td>2,000</td><td>3</td></tr>
        <tr><td><a href="https://open.spotify.com/track/0000000000000000000002">Title (feat. A) - Remix</a></td>
        <td>700</td><td>2</td></tr>
        <tr><td>* <a href="https://open.spotify.com/track/0000000000000000000003">Another</a></td>
        <td>300</td><td>1</td></tr></table>
    """, "html.parser")
    results = kworb.snapshot_ranks(sample, "Song Title", kworb.TRACK_LINK, {"title", "* another"})
    assert [(row.title, row.streams) for row in results] == [("Title (feat. A)", 2000)]


def test_snapshot_and_chart_reject_filters_for_other_metrics():
    client = TestClient(app, base_url="http://localhost")
    endpoint = "/api/observatory/kworb/comparison?artist=0000000000000000000001"
    assert client.get(f"{endpoint}&start=2023-01-01").status_code == 400
    assert client.get(f"{endpoint}&view=chart&start=2023-01-01&end=2023-12-31&release_year=2022").status_code == 400
