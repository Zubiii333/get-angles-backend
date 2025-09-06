module.exports = {
  apps: [
    {
      name: 'crowdfunding-api',
      script: './dist/app.js',
      instances: process.env.NODE_ENV === 'production' ? 'max' : 1,
      exec_mode: process.env.NODE_ENV === 'production' ? 'cluster' : 'fork',
      
      // Environment variables
      env: {
        NODE_ENV: 'development',
        PORT: 3001
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: process.env.PORT || 3001
      },
      
      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      
      // Process management
      max_memory_restart: '500M',
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,
      
      // Monitoring
      monitoring: true,
      pmx: true,
      
      // Auto restart on file changes (development only)
      watch: process.env.NODE_ENV !== 'production' ? ['dist'] : false,
      ignore_watch: ['node_modules', 'logs', 'uploads', 'temp'],
      
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 3000,
      
      // Health check
      health_check_grace_period: 3000,
      
      // Advanced settings
      node_args: process.env.NODE_ENV === 'production' ? 
        ['--max-old-space-size=512'] : 
        ['--max-old-space-size=256', '--inspect=0.0.0.0:9229'],
      
      // Cron restart (production only)
      cron_restart: process.env.NODE_ENV === 'production' ? '0 2 * * *' : undefined,
      
      // Merge logs
      merge_logs: true,
      
      // Time zone
      time: true,
      
      // Source map support
      source_map_support: true,
      
      // Instance variables
      instance_var: 'INSTANCE_ID',
      
      // Graceful start
      wait_ready: true,
      
      // Auto dump
      autorestart: true,
      
      // Error handling
      exp_backoff_restart_delay: 100
    }
  ],
  
  deploy: {
    production: {
      user: process.env.DEPLOY_USER || 'deploy',
      host: process.env.DEPLOY_HOST || 'localhost',
      ref: 'origin/main',
      repo: process.env.DEPLOY_REPO || 'git@github.com:username/crowdfunding-backend.git',
      path: process.env.DEPLOY_PATH || '/var/www/crowdfunding-backend',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env production',
      'pre-setup': '',
      'ssh_options': 'StrictHostKeyChecking=no'
    },
    
    staging: {
      user: process.env.STAGING_USER || 'deploy',
      host: process.env.STAGING_HOST || 'staging.example.com',
      ref: 'origin/develop',
      repo: process.env.DEPLOY_REPO || 'git@github.com:username/crowdfunding-backend.git',
      path: process.env.STAGING_PATH || '/var/www/crowdfunding-backend-staging',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env staging',
      'pre-setup': '',
      'ssh_options': 'StrictHostKeyChecking=no',
      env: {
        NODE_ENV: 'staging',
        PORT: 3002
      }
    }
  }
};