# sourced on the machine: every cache lives on the volume
export HOME=/data/home RUSTUP_HOME=/data/rustup CARGO_HOME=/data/cargo
export PATH=/data/cargo/bin:$PATH
mkdir -p "$HOME"
