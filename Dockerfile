FROM node:22-bookworm-slim AS frontend
WORKDIR /frontend
COPY miniapp/package.json miniapp/package-lock.json ./
RUN npm ci
COPY miniapp ./
COPY app/blankets.json app/daily_tasks.json app/reward_catalog.json app/study_dialogues.json app/picture_words.json app/worlds.json app/english.json app/english_cases.json app/english_finals.json app/yard_activities.json /app/
RUN npm run check && npm run build

FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY --from=frontend /frontend/dist ./miniapp/dist

CMD ["python", "-m", "app"]
