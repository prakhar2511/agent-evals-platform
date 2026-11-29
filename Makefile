.PHONY: up down seed demo test smoke logs

up:
	bash scripts/scaffold-tasks.sh
	docker compose up --build -d
	@echo "UI:  http://localhost:5173"
	@echo "API: http://localhost:3000/api"

down:
	docker compose down

seed:
	docker compose exec backend node dist/scripts/seed.js

demo:
	docker compose exec backend node dist/scripts/demo-experiment.js

test:
	docker compose exec backend npm test

smoke:
	bash scripts/smoke.sh

logs:
	docker compose logs -f backend