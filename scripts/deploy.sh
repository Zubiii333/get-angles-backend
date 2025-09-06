#!/bin/bash

# Crowdfunding Backend API Deployment Script
# This script handles the deployment process for the backend API

set -e  # Exit on any error

# Configuration
APP_NAME="crowdfunding-backend"
NODE_VERSION="18"
PM2_APP_NAME="crowdfunding-api"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if running as root
check_root() {
    if [[ $EUID -eq 0 ]]; then
        log_error "This script should not be run as root"
        exit 1
    fi
}

# Check system requirements
check_requirements() {
    log_info "Checking system requirements..."
    
    # Check Node.js version
    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed"
        exit 1
    fi
    
    NODE_CURRENT=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_CURRENT" -lt "$NODE_VERSION" ]; then
        log_error "Node.js version $NODE_VERSION or higher is required (current: v$NODE_CURRENT)"
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        log_error "npm is not installed"
        exit 1
    fi
    
    # Check PM2 (optional)
    if ! command -v pm2 &> /dev/null; then
        log_warn "PM2 is not installed. Install with: npm install -g pm2"
    fi
    
    log_info "System requirements check passed"
}

# Backup current deployment
backup_deployment() {
    if [ -d "dist" ]; then
        log_info "Creating backup of current deployment..."
        BACKUP_DIR="backup_$(date +%Y%m%d_%H%M%S)"
        mkdir -p "$BACKUP_DIR"
        cp -r dist "$BACKUP_DIR/"
        cp package.json "$BACKUP_DIR/"
        log_info "Backup created in $BACKUP_DIR"
    fi
}

# Install dependencies
install_dependencies() {
    log_info "Installing dependencies..."
    
    # Clean install for production
    if [ "$NODE_ENV" = "production" ]; then
        npm ci --only=production
    else
        npm install
    fi
    
    log_info "Dependencies installed successfully"
}

# Build application
build_application() {
    log_info "Building application..."
    
    # Clean previous build
    rm -rf dist
    
    # Build TypeScript
    npm run build
    
    if [ ! -d "dist" ]; then
        log_error "Build failed - dist directory not created"
        exit 1
    fi
    
    log_info "Application built successfully"
}

# Run tests
run_tests() {
    if [ "$SKIP_TESTS" != "true" ]; then
        log_info "Running tests..."
        npm test
        log_info "Tests passed successfully"
    else
        log_warn "Skipping tests (SKIP_TESTS=true)"
    fi
}

# Setup environment
setup_environment() {
    log_info "Setting up environment..."
    
    # Check if .env file exists
    if [ ! -f ".env" ]; then
        if [ -f ".env.example" ]; then
            log_warn ".env file not found, copying from .env.example"
            cp .env.example .env
            log_warn "Please update .env file with your configuration"
        else
            log_error ".env file not found and no .env.example available"
            exit 1
        fi
    fi
    
    # Validate required environment variables
    source .env
    
    REQUIRED_VARS=("SUPABASE_URL" "SUPABASE_ANON_KEY")
    for var in "${REQUIRED_VARS[@]}"; do
        if [ -z "${!var}" ]; then
            log_error "Required environment variable $var is not set"
            exit 1
        fi
    done
    
    log_info "Environment setup completed"
}

# Setup directories
setup_directories() {
    log_info "Setting up directories..."
    
    # Create necessary directories
    mkdir -p logs
    mkdir -p uploads
    mkdir -p temp
    
    # Set permissions
    chmod 755 logs uploads temp
    
    log_info "Directories setup completed"
}

# Start application with PM2
start_with_pm2() {
    log_info "Starting application with PM2..."
    
    # Stop existing process if running
    pm2 stop "$PM2_APP_NAME" 2>/dev/null || true
    pm2 delete "$PM2_APP_NAME" 2>/dev/null || true
    
    # Start new process
    pm2 start ecosystem.config.js --name "$PM2_APP_NAME"
    pm2 save
    
    log_info "Application started with PM2"
}

# Start application directly
start_direct() {
    log_info "Starting application directly..."
    
    # Kill existing process if running
    pkill -f "node.*dist/app.js" || true
    
    # Start application
    NODE_ENV=production node dist/app.js &
    
    log_info "Application started directly"
}

# Health check
health_check() {
    log_info "Performing health check..."
    
    PORT=${PORT:-3001}
    MAX_ATTEMPTS=30
    ATTEMPT=1
    
    while [ $ATTEMPT -le $MAX_ATTEMPTS ]; do
        if curl -f -s "http://localhost:$PORT/health" > /dev/null; then
            log_info "Health check passed"
            return 0
        fi
        
        log_info "Health check attempt $ATTEMPT/$MAX_ATTEMPTS failed, retrying in 2 seconds..."
        sleep 2
        ATTEMPT=$((ATTEMPT + 1))
    done
    
    log_error "Health check failed after $MAX_ATTEMPTS attempts"
    return 1
}

# Rollback deployment
rollback() {
    log_warn "Rolling back deployment..."
    
    # Stop current application
    pm2 stop "$PM2_APP_NAME" 2>/dev/null || true
    pkill -f "node.*dist/app.js" || true
    
    # Find latest backup
    LATEST_BACKUP=$(ls -t backup_* 2>/dev/null | head -n1)
    
    if [ -n "$LATEST_BACKUP" ] && [ -d "$LATEST_BACKUP" ]; then
        log_info "Restoring from backup: $LATEST_BACKUP"
        
        # Restore files
        rm -rf dist
        cp -r "$LATEST_BACKUP/dist" .
        cp "$LATEST_BACKUP/package.json" .
        
        # Restart application
        if command -v pm2 &> /dev/null; then
            start_with_pm2
        else
            start_direct
        fi
        
        log_info "Rollback completed"
    else
        log_error "No backup found for rollback"
        exit 1
    fi
}

# Main deployment function
deploy() {
    log_info "Starting deployment of $APP_NAME..."
    
    # Pre-deployment checks
    check_root
    check_requirements
    
    # Backup current deployment
    backup_deployment
    
    # Setup environment and directories
    setup_environment
    setup_directories
    
    # Install dependencies and build
    install_dependencies
    build_application
    
    # Run tests
    run_tests
    
    # Start application
    if command -v pm2 &> /dev/null && [ "$USE_PM2" != "false" ]; then
        start_with_pm2
    else
        start_direct
    fi
    
    # Health check
    if ! health_check; then
        log_error "Deployment failed health check"
        if [ "$AUTO_ROLLBACK" = "true" ]; then
            rollback
        fi
        exit 1
    fi
    
    log_info "Deployment completed successfully!"
    log_info "Application is running on port ${PORT:-3001}"
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --skip-tests)
            SKIP_TESTS=true
            shift
            ;;
        --no-pm2)
            USE_PM2=false
            shift
            ;;
        --auto-rollback)
            AUTO_ROLLBACK=true
            shift
            ;;
        --rollback)
            rollback
            exit 0
            ;;
        --health-check)
            health_check
            exit $?
            ;;
        -h|--help)
            echo "Usage: $0 [OPTIONS]"
            echo "Options:"
            echo "  --skip-tests      Skip running tests"
            echo "  --no-pm2          Don't use PM2 for process management"
            echo "  --auto-rollback   Automatically rollback on health check failure"
            echo "  --rollback        Rollback to previous deployment"
            echo "  --health-check    Run health check only"
            echo "  -h, --help        Show this help message"
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            exit 1
            ;;
    esac
done

# Run deployment
deploy