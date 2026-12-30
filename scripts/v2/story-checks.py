"""Run release checks affected by the current story before marking it done."""
import os
import secrets
import time
import subprocess


def run(*args, **options):
    subprocess.run(args, check=True, **options)


def postgres():
    suites = [
        "AdventQuizEditorPostgresTest", "AdventMemberPostgresTest",
        "AdventRankingPostgresTest", "AdventResultPostgresTest",
        "AdventEndpointOwnershipPostgresTest",
    ]
    password = secrets.token_hex(24)
    container = subprocess.check_output([
        "docker", "run", "-d", "-p", "127.0.0.1::5432",
        "--tmpfs", "/var/lib/postgresql/data:rw,size=512m",
        "-e", "POSTGRES_USER=advent", "-e", "POSTGRES_PASSWORD", "postgres:16",
    ], env=dict(os.environ, POSTGRES_PASSWORD=password), text=True).strip()
    try:
        address = subprocess.check_output(["docker", "port", container, "5432/tcp"], text=True).strip()
        for _ in range(60):
            ready = subprocess.run(["docker", "exec", container, "pg_isready", "-h", "127.0.0.1",
                                    "-U", "advent"], stdout=subprocess.DEVNULL)
            if ready.returncode == 0:
                break
            if subprocess.check_output(["docker", "inspect", "-f", "{{.State.Running}}", container], text=True).strip() != "true":
                run("docker", "logs", "--tail", "10", container)
                raise RuntimeError("Arrêt prématuré de PostgreSQL")
            time.sleep(1)
        else:
            raise RuntimeError("PostgreSQL indisponible après 60 secondes")
        env = dict(os.environ, ADVENT_TEST_POSTGRES_USER="advent",
                   ADVENT_TEST_POSTGRES_PASSWORD=password,
                   ADVENT_TEST_POSTGRES_URL=f"jdbc:postgresql://{address}/advent")
        filters = [item for suite in suites for item in ("--tests", "*" + suite)]
        run("./gradlew", "cleanTest", "test", "--no-daemon", *filters, cwd="services/api", env=env)
        run("python3", "scripts/v2/ci/check_reports.py",
            "services/api/build/test-results/test/TEST-*.xml", *suites)
    finally:
        run("docker", "rm", "-fv", container)


def changed_files():
    branch = os.environ.get("HATCAST_V2_BRANCH_DEV", "v2")
    base = subprocess.check_output(["git", "merge-base", branch, "HEAD"], text=True).strip()
    paths = subprocess.check_output(["git", "diff", "--no-renames", "--name-only", "-z", base])
    paths += subprocess.check_output(["git", "ls-files", "--others", "--exclude-standard", "-z"])
    return base, paths.decode().split("\0")


def check(base, paths):
    if any(path.startswith(("apps/web/e2e/", "apps/web/playwright", "scripts/v2/a0-approved-coverage.json",
                            "scripts/v2/release-journeys.json")) for path in paths):
        print("Clôture : inscription des parcours Playwright", flush=True)
        run("node", "scripts/v2/story-coverage.mjs", base, *paths)
    if any(path.startswith(("apps/web/src/", "apps/web/public/", "apps/web/scripts/"))
           or path in {"apps/web/angular.json", "apps/web/package.json", "package-lock.json"}
           for path in paths):
        print("Clôture : compilation Angular de production", flush=True)
        run("npm", "run", "build", "--", "--configuration", "production", cwd="apps/web")
    if any(path.startswith("services/api/src/main/resources/db/migration/")
           or path.endswith("PostgresTest.kt") for path in paths):
        print("Clôture : suites PostgreSQL sur une base temporaire", flush=True)
        postgres()


if __name__ == "__main__":
    check(*changed_files())
