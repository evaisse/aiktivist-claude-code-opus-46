.PHONY: dev start test migrate seed clean

dev:
	bun run dev

start:
	bun run start

test:
	bun test

migrate:
	bun run migrate

seed:
	bun run seed

clean:
	rm -f data/*.db data/*.db-journal data/*.db-wal data/*.db-shm data/*.jsonl

install:
	bun install
