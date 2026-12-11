// Fixed env values for tests, set BEFORE any module's dotenv.config() runs
// (dotenv does not override already-set process.env keys), so the test
// suite behaves the same on every machine regardless of a local .env file.
process.env.APP_NAME = 'HewAgri Ecommerce Backend (test)';
process.env.APP_APAPPACCESKEY = 'test-only-jwt-secret-do-not-use-in-prod';
process.env.APP_COOKIESNAME = 'hewagri_session_test';
process.env.APP_CONNEXIONTOAPPWEB = 'x-ecommerce-kgreen-api';
process.env.APP_CONNEXIONTOAPPMOB = 'x-ecommerce-mobkgreen-api';
