#!/bin/sh
# Entrypoint script for backend development

echo "Waiting for database to be ready..."
# Simple wait for database using netcat
while ! nc -z database 5432; do
  echo "Database is unavailable - sleeping"
  sleep 1
done
echo "Database is ready!"

# Install dependencies if node_modules doesn't exist or is empty
if [ ! -d "node_modules" ] || [ -z "$(ls -A node_modules 2>/dev/null)" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Start the application
echo "Starting backend application..."
exec "$@"
