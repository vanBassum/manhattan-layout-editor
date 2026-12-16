# The simulator for development and tests, in the version that the image of the application has.
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends ngspice && rm -rf /var/lib/apt/lists/*
USER nobody
ENTRYPOINT ["sleep", "infinity"]
