/**
 * pm2 : service WhatsApp HewAgri (binaire Go, voir main.go).
 * Installé dans /var/www/kivugreen/whatsapp par le job « Deploy WhatsApp
 * Service » de .github/workflows/deploy.yml. La session WhatsApp et la clé
 * partagée avec l'API vivent dans ./donnees, jamais écrasé au déploiement.
 */
module.exports = {
  apps: [
    {
      name: 'kivugreen-whatsapp',
      script: './whatsapp-service',
      interpreter: 'none',
      cwd: __dirname,
      env: {
        WA_ADRESSE: '127.0.0.1:8095',
        WA_DONNEES: __dirname + '/donnees',
      },
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
      max_memory_restart: '300M',
      kill_timeout: 15000,
      out_file: '/var/www/kivugreen/logs/pm2/kivugreen-whatsapp-out.log',
      error_file: '/var/www/kivugreen/logs/pm2/kivugreen-whatsapp-error.log',
      time: true,
    },
  ],
};
