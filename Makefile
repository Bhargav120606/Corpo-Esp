PY ?= python

.PHONY: data detect cases api frontend all

data:
	$(PY) -m datagen.generate --out data/generated --seed 42

detect:
	$(PY) -m detect.run --data data/generated --out output/alerts.json --eval-out output/eval.json

cases:
	$(PY) -m investigate.build --data data/generated --alerts output/alerts.json --out output/cases.json

api:
	uvicorn investigate.api:app --port 8000

frontend:
	cd frontend && npm install && npm run dev

all: data detect cases
