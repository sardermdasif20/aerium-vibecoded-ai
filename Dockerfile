FROM python:3.12-slim
WORKDIR /opt/aerium
COPY requirements.lock ./
RUN --mount=type=secret,id=pip_ca \
    if [ -f /run/secrets/pip_ca ]; then export PIP_CERT=/run/secrets/pip_ca; fi; \
    pip install --no-cache-dir --require-hashes -r requirements.lock
RUN useradd --system --create-home aerium && mkdir -p /var/lib/aerium && chown aerium /var/lib/aerium
COPY --chown=aerium:aerium . .
USER aerium
ENV AERIUM_HOST=0.0.0.0 AERIUM_PORT=3000 AERIUM_DATA_DIR=/var/lib/aerium
EXPOSE 3000
CMD ["python", "run.py"]
