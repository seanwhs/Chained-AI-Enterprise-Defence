FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml ./
COPY services/api/ ./services/api/
COPY content/ ./content/
RUN pip install --no-cache-dir fastapi "uvicorn[standard]" pydantic

EXPOSE 8088
USER 1000:1000
CMD ["uvicorn", "services.api.main:app", "--host", "0.0.0.0", "--port", "8088"]
