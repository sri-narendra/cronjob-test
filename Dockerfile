# Dockerfile for Cron Job Test App
# 
# This Dockerfile creates a containerized version of the application
# that can be deployed to any container hosting platform (Render, Docker Hub, etc.)
#
# Build: docker build -t cronjob-test .
# Run:   docker run -p 3000:3000 -e CRON_TOKEN=your-token cronjob-test

# Use official Node.js LTS image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy package files first (for better caching)
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm ci --production || npm install --production

# Copy application files
COPY . .

# Create data directory for logs
RUN mkdir -p /app/data

# Expose the port the app runs on
EXPOSE 3000

# Environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (res) => process.exit(res.statusCode === 200 ? 0 : 1))"

# Start the application
CMD ["npm", "start"]