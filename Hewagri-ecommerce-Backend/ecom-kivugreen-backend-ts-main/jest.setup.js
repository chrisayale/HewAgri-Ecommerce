// Fixed env values for tests, set BEFORE any module's dotenv.config() runs
// (dotenv does not override already-set process.env keys), so the test
// suite behaves the same on every machine regardless of a local .env file.
process.env.APP_NAME = 'HewAgri Ecommerce Backend (test)';
process.env.APP_APAPPACCESKEY = 'test-only-jwt-secret-do-not-use-in-prod';
process.env.APP_COOKIESNAME = 'hewagri_session_test';
process.env.APP_CONNEXIONTOAPPWEB = 'x-ecommerce-kgreen-api';
process.env.APP_CONNEXIONTOAPPMOB = 'x-ecommerce-mobkgreen-api';
process.env.KECCEL_API_KEY = 'test-keccel-api-key';
process.env.KECCEL_OTP_CHANNEL = '1';
process.env.KECCEL_OTP_URL = 'https://ksm.keccel.com/api/v2/otp';
process.env.KECCEL_SMS_TOKEN = 'test-keccel-sms-token';
process.env.KECCEL_SMS_FROM = 'KIVUGREEN';
process.env.KECCEL_SMS_URL = 'https://api.keccel.com/sms/v2/message.asp';
