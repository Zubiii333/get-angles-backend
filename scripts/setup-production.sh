#!/bin/bash

# Production Environment Setup Script
# This script sets up the production environment for the crowdfunding backend API

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_step() {
    echo -e "${BLUE}[STEP]${NC} $1"
}

# Check if running as root
if [[ $EUID -eq 0 ]]; then
    log_error "This script should not be run as root"
    exit 1
fi

log_info "Setting up production environment for Crowdfunding Backend API"

# Step 1: Update system packages
log_step "1. Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Step 2: Install Node.js and npm
log_step "2. Installing Node.js and npm..."
if ! command -v node &> /dev/null; then
    # Install Node.js 18.x
    curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
    sudo apt-get install -y nodejs
    log_info "Node.js installed: $(node -v)"
else
    log_info "Node.js already installed: $(node -v)"
fi

# Step 3: Install PM2 globally
log_step "3. Installing PM2..."
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
    log_info "PM2 installed: $(pm2 -v)"
else
    log_info "PM2 already installed: $(pm2 -v)"
fi

# Step 4: Install Nginx (optional reverse proxy)
log_step "4. Installing Nginx..."
if ! command -v nginx &> /dev/null; then
    sudo apt install -y nginx
    sudo systemctl enable nginx
    sudo systemctl start nginx
    log_info "Nginx installed and started"
else
    log_info "Nginx already installed"
fi

# Step 5: Install and configure UFW firewall
log_step "5. Configuring firewall..."
if ! command -v ufw &> /dev/null; then
    sudo apt install -y ufw
fi

# Configure firewall rules
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'
sudo ufw allow 3001/tcp  # API port
sudo ufw --force enable
log_info "Firewall configured"

# Step 6: Create application user and directories
log_step "6. Setting up application user and directories..."
APP_USER="crowdfunding"
APP_DIR="/var/www/crowdfunding-backend"

# Create application user if it doesn't exist
if ! id "$APP_USER" &>/dev/null; then
    sudo useradd -r -s /bin/bash -d "$APP_DIR" "$APP_USER"
    log_info "Created application user: $APP_USER"
else
    log_info "Application user already exists: $APP_USER"
fi

# Create application directory
sudo mkdir -p "$APP_DIR"
sudo chown "$APP_USER:$APP_USER" "$APP_DIR"

# Create subdirectories
sudo -u "$APP_USER" mkdir -p "$APP_DIR"/{logs,uploads,temp,backups}
sudo chmod 755 "$APP_DIR"/{logs,uploads,temp,backups}

log_info "Application directories created"

# Step 7: Configure log rotation
log_step "7. Setting up log rotation..."
sudo tee /etc/logrotate.d/crowdfunding-backend > /dev/null <<EOF
$APP_DIR/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 $APP_USER $APP_USER
    postrotate
        pm2 reloadLogs
    endscript
}
EOF
log_info "Log rotation configured"

# Step 8: Create systemd service for PM2
log_step "8. Setting up PM2 systemd service..."
sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u "$APP_USER" --hp "$APP_DIR"
log_info "PM2 systemd service configured"

# Step 9: Configure Nginx reverse proxy
log_step "9. Configuring Nginx reverse proxy..."
sudo tee /etc/nginx/sites-available/crowdfunding-backend > /dev/null <<EOF
server {
    listen 80;
    server_name _;  # Replace with your domain
    
    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    
    # Rate limiting
    limit_req_zone \$binary_remote_addr zone=api:10m rate=10r/s;
    
    location / {
        limit_req zone=api burst=20 nodelay;
        
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
    
    # Health check endpoint
    location /health {
        proxy_pass http://localhost:3001/health;
        access_log off;
    }
    
    # Static files (uploads)
    location /uploads {
        alias $APP_DIR/uploads;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    
    # Security
    location ~ /\. {
        deny all;
    }
}
EOF

# Enable the site
sudo ln -sf /etc/nginx/sites-available/crowdfunding-backend /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

log_info "Nginx reverse proxy configured"

# Step 10: Set up SSL with Let's Encrypt (optional)
log_step "10. Setting up SSL certificate..."
read -p "Do you want to set up SSL with Let's Encrypt? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if ! command -v certbot &> /dev/null; then
        sudo apt install -y certbot python3-certbot-nginx
    fi
    
    read -p "Enter your domain name: " DOMAIN_NAME
    if [ -n "$DOMAIN_NAME" ]; then
        # Update Nginx config with domain name
        sudo sed -i "s/server_name _;/server_name $DOMAIN_NAME;/" /etc/nginx/sites-available/crowdfunding-backend
        sudo nginx -t && sudo systemctl reload nginx
        
        # Get SSL certificate
        sudo certbot --nginx -d "$DOMAIN_NAME" --non-interactive --agree-tos --email admin@"$DOMAIN_NAME"
        log_info "SSL certificate configured for $DOMAIN_NAME"
    else
        log_warn "No domain name provided, skipping SSL setup"
    fi
else
    log_info "Skipping SSL setup"
fi

# Step 11: Create monitoring script
log_step "11. Setting up monitoring..."
sudo tee /usr/local/bin/crowdfunding-monitor.sh > /dev/null <<'EOF'
#!/bin/bash

# Crowdfunding Backend Monitoring Script

APP_NAME="crowdfunding-api"
LOG_FILE="/var/log/crowdfunding-monitor.log"
HEALTH_URL="http://localhost:3001/health"

log_message() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" >> "$LOG_FILE"
}

# Check if PM2 process is running
if ! pm2 list | grep -q "$APP_NAME.*online"; then
    log_message "ERROR: $APP_NAME is not running, attempting to restart"
    pm2 restart "$APP_NAME"
    sleep 5
fi

# Health check
if ! curl -f -s "$HEALTH_URL" > /dev/null; then
    log_message "ERROR: Health check failed for $APP_NAME"
    pm2 restart "$APP_NAME"
else
    log_message "INFO: Health check passed for $APP_NAME"
fi

# Check disk space
DISK_USAGE=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')
if [ "$DISK_USAGE" -gt 80 ]; then
    log_message "WARNING: Disk usage is at ${DISK_USAGE}%"
fi

# Check memory usage
MEMORY_USAGE=$(free | awk 'NR==2{printf "%.0f", $3*100/$2}')
if [ "$MEMORY_USAGE" -gt 80 ]; then
    log_message "WARNING: Memory usage is at ${MEMORY_USAGE}%"
fi
EOF

sudo chmod +x /usr/local/bin/crowdfunding-monitor.sh

# Add monitoring cron job
(crontab -l 2>/dev/null; echo "*/5 * * * * /usr/local/bin/crowdfunding-monitor.sh") | crontab -

log_info "Monitoring script configured"

# Step 12: Create backup script
log_step "12. Setting up backup script..."
sudo tee /usr/local/bin/crowdfunding-backup.sh > /dev/null <<EOF
#!/bin/bash

# Crowdfunding Backend Backup Script

APP_DIR="$APP_DIR"
BACKUP_DIR="\$APP_DIR/backups"
DATE=\$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="backup_\$DATE"

# Create backup directory
mkdir -p "\$BACKUP_DIR"

# Backup application files
tar -czf "\$BACKUP_DIR/\$BACKUP_NAME.tar.gz" \\
    --exclude=node_modules \\
    --exclude=logs \\
    --exclude=temp \\
    --exclude=backups \\
    -C "\$APP_DIR" .

# Keep only last 7 backups
cd "\$BACKUP_DIR"
ls -t *.tar.gz | tail -n +8 | xargs -r rm

echo "Backup completed: \$BACKUP_NAME.tar.gz"
EOF

sudo chmod +x /usr/local/bin/crowdfunding-backup.sh

# Add backup cron job (daily at 2 AM)
(crontab -l 2>/dev/null; echo "0 2 * * * /usr/local/bin/crowdfunding-backup.sh") | crontab -

log_info "Backup script configured"

# Step 13: Final security hardening
log_step "13. Applying security hardening..."

# Disable root login via SSH
sudo sed -i 's/#PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config
sudo sed -i 's/PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config

# Disable password authentication (if SSH keys are set up)
read -p "Do you want to disable SSH password authentication? (only if SSH keys are configured) (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    sudo sed -i 's/#PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config
    sudo sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config
    log_info "SSH password authentication disabled"
fi

sudo systemctl restart ssh

# Install fail2ban
if ! command -v fail2ban-server &> /dev/null; then
    sudo apt install -y fail2ban
    sudo systemctl enable fail2ban
    sudo systemctl start fail2ban
    log_info "Fail2ban installed and configured"
fi

log_info "Security hardening completed"

# Step 14: Summary and next steps
log_step "14. Setup completed!"

echo
log_info "Production environment setup completed successfully!"
echo
echo "Next steps:"
echo "1. Copy your application code to: $APP_DIR"
echo "2. Create and configure .env file with production settings"
echo "3. Install dependencies: npm ci --only=production"
echo "4. Build the application: npm run build"
echo "5. Start with PM2: pm2 start ecosystem.config.js --env production"
echo "6. Save PM2 configuration: pm2 save"
echo
echo "Useful commands:"
echo "- Check application status: pm2 status"
echo "- View logs: pm2 logs crowdfunding-api"
echo "- Restart application: pm2 restart crowdfunding-api"
echo "- Monitor application: pm2 monit"
echo "- Check Nginx status: sudo systemctl status nginx"
echo "- View monitoring logs: tail -f /var/log/crowdfunding-monitor.log"
echo
echo "Security notes:"
echo "- Firewall is enabled with necessary ports open"
echo "- Nginx reverse proxy is configured"
echo "- Log rotation is set up"
echo "- Monitoring and backup scripts are scheduled"
echo "- Basic security hardening has been applied"
echo
log_info "Setup completed successfully!"