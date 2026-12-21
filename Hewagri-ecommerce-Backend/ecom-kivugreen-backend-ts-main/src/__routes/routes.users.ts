import { onValidate, userModelOnSignin, userModelValidator, decoderCorpsEnrolement } from '../__middlewares/middleware.datavalidator'
import { __controllerUsers } from '../__controllers/controller.users'
import { fileUploadMiddlewares } from '../__middlewares/middleware.fileupload'
import { limiterResend, limiterSignin, limiterSignup, limiterVerify } from '../__middlewares/middleware.ratelimit'
import express from 'express'

export const __routesUsers = express.Router()

// Upload avatar - middleware fileUpload pour champ 'avatar'
__routesUsers.put("/user/avatar", ...fileUploadMiddlewares.avatar, __controllerUsers.updateavatar)
__routesUsers.put("/user/resetpassword", __controllerUsers.resetpassword)
__routesUsers.put("/user/changepassword", __controllerUsers.changepassword)
__routesUsers.post("/user/authentification", __controllerUsers.otp)
__routesUsers.put("/user/recoverypassword", __controllerUsers.recoverypassword)
// Brute-force protection on the auth-sensitive endpoints (was defined but never mounted anywhere)
__routesUsers.post("/user/auth", limiterSignin as any, onValidate(userModelOnSignin), __controllerUsers.auth)
__routesUsers.post("/user/auth/bank", limiterSignin as any, onValidate(userModelOnSignin), __controllerUsers.authbank)
// Connexion POS d'une coopérative par son code PIN - voir controller.users.ts authcooperative().
__routesUsers.post("/user/auth/cooperative", limiterSignin as any, __controllerUsers.authcooperative)
__routesUsers.post("/user/signin", limiterSignin as any, onValidate(userModelOnSignin), __controllerUsers.signin)
// Connexion agriculteur par scan de carte + PIN (voir controller.users.ts
// loginparcarte()) - même protection anti-bruteforce que signin().
__routesUsers.post("/user/loginparcarte", limiterSignin as any, __controllerUsers.loginparcarte)
__routesUsers.put("/user/definirpin", __controllerUsers.definirpin)
// Connexion du site par numéro + code PIN à 4 chiffres, et création/réinitialisation
// du PIN par code SMS - voir controller.users.ts signinpin()/demandercodepin()/definirpinparcode().
__routesUsers.post("/user/signinpin", limiterSignin as any, __controllerUsers.signinpin)
__routesUsers.post("/user/pin/demandercode", limiterResend as any, __controllerUsers.demandercodepin)
__routesUsers.post("/user/pin/definir", limiterVerify as any, __controllerUsers.definirpinparcode)
__routesUsers.post("/user/signup", limiterSignup as any, __controllerUsers.signup) //
// Multipart accepté (photos KYC de l'enrôlement POS) ; un corps JSON
// (admin, identification) passe inchangé.
__routesUsers.post("/user/register", ...fileUploadMiddlewares.enrolementMembre, decoderCorpsEnrolement, onValidate(userModelValidator), __controllerUsers.register)
__routesUsers.post("/user/add", ...fileUploadMiddlewares.enrolementMembre, decoderCorpsEnrolement, onValidate(userModelValidator), __controllerUsers.register)
__routesUsers.put("/user/validate/:iduser", __controllerUsers.validate)
__routesUsers.put("/user/verify", limiterVerify as any, __controllerUsers.verify)
__routesUsers.put("/user/resendcode", limiterResend as any, __controllerUsers.resendcode)
__routesUsers.get("/list", __controllerUsers.list)
__routesUsers.get("/list/byrole/:idrole", __controllerUsers.listbyrole)
__routesUsers.get("/list/byname/:name", __controllerUsers.listbyname)
__routesUsers.get("/user/:iduser", __controllerUsers.profile)
__routesUsers.put("/user/:iduser", __controllerUsers.update)
__routesUsers.delete("/user/:iduser", __controllerUsers.delete)
