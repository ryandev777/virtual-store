#!/bin/sh
set -e

node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
node dist/database/seeds/run-seed.js
exec node dist/main.js
