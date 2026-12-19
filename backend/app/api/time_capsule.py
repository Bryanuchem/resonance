from datetime import date
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response

from app.core.settings import settings
from app.schema.time_capsule import ClearHistory, HistoryOverview, HistoryPage, HistoryStatus
from app.service.time_capsule import read_history, read_overview
from app.service.time_capsule_controls import (
    HistoryChanged, clear_history, export_history, read_status, resume_imports,
)
from app.service.time_capsule_imports import ReviewUnavailable, scan_inbox
from app.service.time_capsule_insights import entity, insights, load_plays, page_plays

router = APIRouter(prefix="/time-capsule", tags=["Time Capsule"])


def history_zone(zone):
    try:
        return ZoneInfo(zone)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise HTTPException(400, "Unknown timezone.") from error


@router.get("/on-this-day")
def on_this_day(day: date, zone: str = "UTC") -> HistoryOverview:
    return read_overview(settings.history_database, day, history_zone(zone))


@router.get("/status")
def status() -> HistoryStatus:
    return read_status(settings.history_database)


def require_action(origin, provided, expected):
    if origin != settings.frontend_origin or provided != expected:
        raise HTTPException(403, "Open Time Capsule in the configured Resonance app.")


@router.post("/history/export", response_class=Response)
def download_history(origin: str = Header(), x_resonance_action: str = Header()):
    require_action(origin, x_resonance_action, "history-export")
    return Response(
        content=export_history(settings.history_database),
        media_type="application/json",
        headers={
            "Cache-Control": "no-store",
            "Content-Disposition": 'attachment; filename="resonance-history.json"',
        },
    )


@router.delete("/history", status_code=204)
def remove_history(
    confirmation: ClearHistory,
    origin: str = Header(),
    x_resonance_action: str = Header(),
):
    require_action(origin, x_resonance_action, "history-clear")
    try:
        clear_history(settings.history_database, confirmation.revision)
    except HistoryChanged as error:
        raise HTTPException(409, str(error)) from error
    return Response(status_code=204)


@router.post("/imports/resume", status_code=204)
def resume(
    revision: int = Query(ge=0),
    origin: str = Header(),
    x_resonance_action: str = Header(),
):
    require_action(origin, x_resonance_action, "history-resume")
    try:
        resume_imports(settings.history_database, revision)
    except HistoryChanged as error:
        raise HTTPException(409, str(error)) from error
    return Response(status_code=204)


@router.get("/history")
def history(
    start: date | None = None,
    end: date | None = None,
    zone: str = "UTC",
    offset: int = Query(default=0, ge=0),
    artist: str = Query(default="", max_length=500),
    compare: str = Query(default="", max_length=500),
) -> HistoryPage:
    if start and end and start > end:
        raise HTTPException(400, "Choose an end date on or after the start.")
    artists = tuple(dict.fromkeys(name.strip() for name in (artist, compare) if name.strip()))
    return read_history(settings.history_database, start, end, history_zone(zone), offset, artists)


def insight_scope(
    start: date | None = None,
    end: date | None = None,
    zone: str = "UTC",
    demo: bool = False,
):
    if start and end and start > end:
        raise HTTPException(400, "Choose an end date on or after the start.")
    if any(day and not 1900 <= day.year <= 2100 for day in (start, end)):
        raise HTTPException(400, "Choose dates between 1900 and 2100.")
    return start, end, history_zone(zone), demo


@router.get("/insights")
def listening_insights(
    response: Response,
    scope=Depends(insight_scope),
    metric: Literal["time", "plays"] = "time",
    compare_start: date | None = None,
    compare_end: date | None = None,
):
    start, end, zone, demo = scope
    if bool(compare_start) != bool(compare_end) or (
        compare_start and compare_end and compare_start > compare_end
    ):
        raise HTTPException(400, "Choose a valid comparison start and end date.")
    response.headers["Cache-Control"] = "no-store"
    return insights(
        load_plays(settings.history_database, zone, demo), start, end, metric, compare_start, compare_end,
    )


@router.get("/insights/entity")
def listening_entity(
    response: Response,
    artist: str = Query(min_length=1),
    title: str | None = None,
    scope=Depends(insight_scope),
    metric: Literal["time", "plays"] = "time",
):
    start, end, zone, demo = scope
    data = entity(load_plays(settings.history_database, zone, demo), start, end, metric, artist, title)
    if data is None:
        raise HTTPException(404, "No play history for that artist or song.")
    response.headers["Cache-Control"] = "no-store"
    return data


@router.get("/insights/plays")
def listening_plays(
    response: Response,
    scope=Depends(insight_scope),
    artist: str | None = None,
    title: str | None = None,
    weekday: int | None = Query(default=None, ge=0, le=6),
    hour: int | None = Query(default=None, ge=0, le=23),
    offset: int = Query(default=0, ge=0, le=2_147_483_647),
):
    start, end, zone, demo = scope
    response.headers["Cache-Control"] = "no-store"
    return page_plays(settings.history_database, zone, demo, start, end, artist, title, weekday, hour, offset)


@router.post("/imports/scan", status_code=204)
def scan(
    review: str | None = Query(default=None, pattern=r"^[a-f0-9]{64}$"),
    x_resonance_action: str = Header(),
):
    if x_resonance_action != "history-import":
        raise HTTPException(403, "Import action header is required.")

    try:
        scanned = scan_inbox(
            settings.history_inbox, settings.history_database,
            approve=review, downloads=settings.history_downloads,
        )
    except ReviewUnavailable as error:
        raise HTTPException(404, str(error)) from error
    if not scanned:
        raise HTTPException(409, "Resume imports in Data controls before scanning.")
    return Response(status_code=204)
