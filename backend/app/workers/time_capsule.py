import asyncio
import logging
import sqlite3
from contextlib import asynccontextmanager, suppress
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.core.settings import settings
from app.service.time_capsule_imports import scan_inbox

logger = logging.getLogger(__name__)
DOWNLOADS_SCAN_INTERVAL = 60


def seconds_until_scan(hour, timezone_name):
    zone = ZoneInfo(timezone_name) if timezone_name else None
    now = datetime.now().astimezone(zone)
    day = now.date()
    target = datetime.combine(day, time(hour), zone).astimezone(zone)
    if target.timestamp() <= now.timestamp():
        day += timedelta(days=1)
        target = datetime.combine(day, time(hour), zone).astimezone(zone)
    return target.timestamp() - now.timestamp()


async def run_inbox_schedule():
    while True:
        try:
            await asyncio.to_thread(scan_inbox, settings.history_inbox, settings.history_database)
        except (OSError, sqlite3.Error):
            logger.warning("Time Capsule inbox scan failed. Retrying in five minutes.")
            await asyncio.sleep(300)
            continue

        await asyncio.sleep(seconds_until_scan(
            settings.history_import_hour, settings.history_import_timezone,
        ))


async def watch_downloads():
    while True:
        try:
            await asyncio.to_thread(
                scan_inbox, None, settings.history_database, downloads=settings.history_downloads,
            )
        except (OSError, sqlite3.Error):
            logger.warning("Time Capsule Downloads scan failed. Retrying in one minute.")
        await asyncio.sleep(DOWNLOADS_SCAN_INTERVAL)


@asynccontextmanager
async def lifespan(app):
    tasks = [asyncio.create_task(run_inbox_schedule())]
    if settings.history_downloads is not None:
        tasks.append(asyncio.create_task(watch_downloads()))
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        for task in tasks:
            with suppress(asyncio.CancelledError):
                await task
