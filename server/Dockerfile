FROM node:20-alpine

WORKDIR /app

# Required by scripts/backup.js. Keep it in the same immutable application
# image so scheduled/manual backups do not depend on host tooling.
RUN apk add --no-cache mysql-client

# Install dependencies first for better caching
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source code
COPY . .

# Expose port
EXPOSE 3001

# Command to run the application
CMD ["npm", "start"]
