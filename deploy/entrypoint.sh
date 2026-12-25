#!/bin/sh
set -eu
umask 077

USERMAP_UID=${USERMAP_UID:-10001}
USERMAP_GID=${USERMAP_GID:-10001}

validate_id() {
    name=$1
    value=$2

    case "$value" in
        ''|0*|*[!0-9]*)
            echo "$name must be a positive decimal ID without leading zeros: $value" >&2
            exit 1
            ;;
    esac
}

validate_id USERMAP_UID "$USERMAP_UID"
validate_id USERMAP_GID "$USERMAP_GID"

prepare_directory() {
    name=$1
    directory=$2

    case "$directory" in
        /*) ;;
        *) echo "$name must be an absolute path: $directory" >&2; exit 1 ;;
    esac

    while [ "$directory" != "/" ] && [ "${directory%/}" != "$directory" ]; do
        directory=${directory%/}
    done

    if [ "$directory" = "/" ] || [ -L "$directory" ]; then
        echo "$name must be a directory, not a root path or symbolic link: $directory" >&2
        exit 1
    fi

    if [ ! -e "$directory" ]; then
        if [ "$(id -u)" -ne 0 ]; then
            echo "$name directory is missing and the container is not allowed to initialize it: $directory" >&2
            exit 1
        fi
        if ! mkdir -m 700 -- "$directory"; then
            echo "Could not create $name directory: $directory" >&2
            exit 1
        fi
        if ! chown "$USERMAP_UID:$USERMAP_GID" -- "$directory"; then
            echo "Could not assign $name directory to UID/GID $USERMAP_UID:$USERMAP_GID: $directory" >&2
            exit 1
        fi
    fi

    if [ ! -d "$directory" ]; then
        echo "$name path is not a directory: $directory" >&2
        exit 1
    fi

    if [ "$(id -u)" -eq 0 ]; then
        accessible=$(setpriv --reuid="$USERMAP_UID" --regid="$USERMAP_GID" --clear-groups -- \
            sh -c 'test -w "$1" && test -x "$1"' sh "$directory" && echo yes || echo no)
    else
        accessible=$(test -w "$directory" && test -x "$directory" && echo yes || echo no)
    fi

    if [ "$accessible" != yes ]; then
        echo "$name directory must be writable and accessible by UID/GID $USERMAP_UID:$USERMAP_GID: $directory" >&2
        exit 1
    fi
}

prepare_directory MONKEY_DATA_PATH "${MONKEY_DATA_PATH:-/data}"

if [ -n "${MONKEY_EXPORT_PATH:-}" ]; then
    prepare_directory MONKEY_EXPORT_PATH "$MONKEY_EXPORT_PATH"
fi

if [ "$(id -u)" -eq 0 ]; then
    if ! chown "$USERMAP_UID:$USERMAP_GID" /dev/fd/1 /dev/fd/2; then
        echo "Could not prepare application log descriptors for UID/GID $USERMAP_UID:$USERMAP_GID." >&2
        exit 1
    fi

    exec setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs \
        --reuid="$USERMAP_UID" --regid="$USERMAP_GID" --clear-groups -- \
        /usr/bin/tini -- /usr/bin/dotnet /app/PocketMonkey.Host.dll
fi

if [ "$(id -u)" != "$USERMAP_UID" ] || [ "$(id -g)" != "$USERMAP_GID" ]; then
    echo "The application must run as UID/GID $USERMAP_UID:$USERMAP_GID." >&2
    exit 1
fi

exec /usr/bin/tini -- /usr/bin/dotnet /app/PocketMonkey.Host.dll
