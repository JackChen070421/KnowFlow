"""Aggregate only event metadata. Never materialize a student's conversation."""

import json
import sqlite3
import time
from collections import Counter, defaultdict
from contextlib import closing

from .companion import CATALOG, KINDS


def behavior(journal, auth, sid, days):
    result = {"days": days, "topics": []}
    if journal is None or not journal.path.is_file():
        return result
    counts = defaultdict(Counter)
    now = int(time.time())
    try:
        with closing(sqlite3.connect(journal.path.as_uri() + "?mode=ro", uri=True)) as db:
            for username in auth.student_accounts(sid):
                owner = json.dumps([username, sid])
                rows = db.execute(
                    """SELECT topic,kind,count(*) FROM events
                       WHERE owner=? AND at BETWEEN ? AND ? GROUP BY topic,kind""",
                    (owner, now - days * 86400, now),
                )
                for topic, kind, count in rows:
                    if topic in CATALOG and kind in KINDS:
                        counts[topic][kind] += count
    except sqlite3.Error:
        return result
    result["topics"] = [
        dict(topic=topic, counts=dict(counts[topic]))
        for topic in sorted(counts, key=lambda x: (-sum(counts[x].values()), x))
    ]
    return result
