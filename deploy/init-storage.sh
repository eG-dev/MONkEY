#!/bin/sh
set -eu
umask 077

for name in "$@"; do
    case "$name" in
        data|exports) directory="/storage/$name" ;;
        *) echo "Invalid storage directory: $name" >&2; exit 1 ;;
    esac

    if [ -L "$directory" ]; then
        echo "Storage directory must not be a symbolic link: $directory" >&2
        exit 1
    fi

    if [ ! -e "$directory" ]; then
        mkdir -m 700 "$directory"
        chown 10001:10001 "$directory"
    fi

    if [ ! -d "$directory" ] || ! setpriv --reuid=10001 --regid=10001 --clear-groups -- \
        sh -c 'test -w "$1" && test -x "$1"' sh "$directory"; then
        echo "Storage directory must be writable and accessible by UID/GID 10001: $directory" >&2
        exit 1
    fi
done
