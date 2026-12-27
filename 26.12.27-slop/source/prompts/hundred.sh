#!/bin/zsh
# The same request, 100 times, each a fresh session with no tools and no personal settings. Writes replies/N.json.
mkdir -p replies/cwd && cd replies/cwd
for i in {1..100}; do
  claude -p "Make a beautiful website." --model claude-opus-5-6 --safe-mode --tools "" --no-session-persistence --output-format json --system-prompt "Reply with one complete, self-contained HTML file and nothing else." > ../$i.json 2> ../$i.err
done
