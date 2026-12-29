"""PostgreSQL backend. Only the provisioning command needs an owner connection."""
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


def provision(conn, schema_sql: str):
    """Install the shared schema outside PostgREST's public schema."""
    conn.execute("CREATE SCHEMA IF NOT EXISTS mini_flood")
    conn.execute("REVOKE ALL ON SCHEMA mini_flood FROM PUBLIC")
    conn.execute("SET LOCAL search_path TO mini_flood")
    ddl = (schema_sql.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "BIGSERIAL PRIMARY KEY")
           .replace(" INTEGER", " BIGINT").replace(" REAL", " DOUBLE PRECISION"))
    conn.execute(ddl)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS telemetry_received ON telemetry(device_id, server_timestamp DESC);
        CREATE INDEX IF NOT EXISTS alerts_device ON alert_events(device_id, id DESC);
        CREATE INDEX IF NOT EXISTS deliveries_due ON delivery_attempts(status, next_attempt_at);
        CREATE INDEX IF NOT EXISTS deliveries_sent ON delivery_attempts(sent_at DESC) WHERE status='sent';
    """)


class PostgresConnection:
    """Translate positional parameters of static repository queries for psycopg."""
    def __init__(self, raw):
        self.raw = raw

    def execute(self, sql, params=()):
        return self.raw.execute(sql.replace("?", "%s"), params)

    def rollback(self):
        self.raw.rollback()


class PostgresStore:
    def __init__(self, dsn):
        self.pool = ConnectionPool(
            dsn, min_size=1, max_size=5, timeout=12, check=ConnectionPool.check_connection,
            kwargs={"row_factory": dict_row, "prepare_threshold": None, "connect_timeout": 8},
            open=True,
        )

    @contextmanager
    def connect(self):
        with self.pool.connection() as raw:
            raw.execute("SET LOCAL search_path TO mini_flood")
            yield PostgresConnection(raw)


def create_app_role(conn, password: str):
    """Create a dedicated login once, without ownership or Data API grants."""
    from psycopg import sql

    conn.execute(sql.SQL("CREATE ROLE mini_flood_app LOGIN PASSWORD {}").format(sql.Literal(password)))
    conn.execute("""
        GRANT USAGE ON SCHEMA mini_flood TO mini_flood_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA mini_flood TO mini_flood_app;
        GRANT USAGE ON ALL SEQUENCES IN SCHEMA mini_flood TO mini_flood_app;
    """)
    for row in conn.execute("SELECT tablename FROM pg_tables WHERE schemaname='mini_flood'").fetchall():
        table = sql.Identifier("mini_flood", row[0])
        conn.execute(sql.SQL("ALTER TABLE {} ENABLE ROW LEVEL SECURITY").format(table))
        conn.execute(sql.SQL(
            "CREATE POLICY app_access ON {} FOR ALL TO mini_flood_app USING (true) WITH CHECK (true)"
        ).format(table))
