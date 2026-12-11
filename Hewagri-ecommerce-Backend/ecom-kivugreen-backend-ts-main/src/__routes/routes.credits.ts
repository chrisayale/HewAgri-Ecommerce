import { creditModelValidator, onValidate } from "../__middlewares/middleware.datavalidator"
import { cooperativeIsolation } from "../__middlewares/middleware.cooperativeIsolation"
import { __controllersCredits } from "../__controllers/controller.credits"
import express from "express"

export const __routesCredits = express.Router()

// NOTE: /credit/validate/:id_credit and /credit/changestatus/:id_credit are
// intentionally NOT coop-isolated: they are bank-side actions (the bank
// responsible validates credits across cooperatives), not coop-scoped ones.
__routesCredits.get("/list", __controllersCredits.list)
__routesCredits.post("/credit/add", onValidate(creditModelValidator),__controllersCredits.add)
__routesCredits.put("/credit/validate/:id_credit",__controllersCredits.validate)
__routesCredits.put("/credit/changestatus/:id_credit",__controllersCredits.changestatus)
__routesCredits.get("/bystatus/:status",__controllersCredits.listbystatus)
__routesCredits.get("/bymember/:id_member/:status",__controllersCredits.listbyuserandbystatus)
__routesCredits.get("/bymember/:id_member",__controllersCredits.listbyuser)
__routesCredits.get("/bymembercard/:id_card",__controllersCredits.listbyidcarduser)
__routesCredits.get("/bycooperative/:id_cooperative/:status", cooperativeIsolation.ownCooperativeParam(), __controllersCredits.listbycooperativeandbystatus)
__routesCredits.get("/bycooperative/:id_cooperative", cooperativeIsolation.ownCooperativeParam(), __controllersCredits.listbycooperative)
__routesCredits.put("/credit/:idcredit", cooperativeIsolation.resource('Credits'), __controllersCredits.update)
__routesCredits.delete("/credit/:idcredit", cooperativeIsolation.resource('Credits'), __controllersCredits.delete)