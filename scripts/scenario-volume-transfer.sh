#!/bin/bash
set -euo pipefail

# Runs only in the isolated helper container with the selected named volumes.
[[ "$(id -u)" == 10001 && -d /target && -w /target && -x /target ]]
grep -q ' /target ' /proc/self/mountinfo

check_tree() {
    local rejected
    rejected=$(find "$1" \( ! -type d ! -type f -o ! -readable -o -type d ! -executable \) -print -quit)
    [[ -z "$rejected" ]]
}

inventory() {
    cd "$1"
    find . -mindepth 1 -printf '%y %m %P\0' | LC_ALL=C sort -z
    find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum --zero
}

check_tree /target
[[ -z "$(find /target -type d ! -writable -print -quit)" ]]
if [[ "$1" == check ]]; then
    exit 0
fi

[[ "$1" == replace && -s /source/monkey.db ]]
grep -q ' /source ro' /proc/self/mountinfo
check_tree /source
(inventory /source) > /tmp/expected
find /target -mindepth 1 -delete
cp -R --preserve=mode /source/. /target/
(inventory /target) > /tmp/actual
cmp /tmp/expected /tmp/actual
