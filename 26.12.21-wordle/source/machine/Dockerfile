FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends build-essential git curl ca-certificates python3 unzip zip xz-utils procps openssh-server rsync && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /usr/local/bin/bazel https://github.com/bazelbuild/bazelisk/releases/download/v1.25.0/bazelisk-linux-amd64 && chmod +x /usr/local/bin/bazel
RUN curl -fsSL -o /usr/local/bin/rustup-init https://static.rust-lang.org/rustup/dist/x86_64-unknown-linux-gnu/rustup-init && chmod +x /usr/local/bin/rustup-init
CMD ["sleep", "infinity"]
