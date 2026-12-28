# Disposable local/CI database only. Production uses an independently secured service.
FROM mongo:8.0

USER root
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
    && DEBIAN_FRONTEND=noninteractive apt-get purge -y mongodb-org-tools mongodb-database-tools \
    && rm -rf /var/lib/apt/lists/* /opt/js-yaml \
    && rm -f /usr/local/bin/gosu /usr/local/bin/js-yaml /usr/local/bin/docker-entrypoint.sh

# The upstream image initializes these directories with mongodb ownership.
# No root step-down tool, YAML parser or database export utilities are needed here.
USER mongodb
ENTRYPOINT ["mongod"]
CMD ["--bind_ip_all"]
