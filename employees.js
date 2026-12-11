import { Router } from "express";
import { z } from "zod";
import { getEmployeeModel } from "../models/tenant/Employee.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const Employee = getEmployeeModel(req.tenantDb);
    const employees = await Employee.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ employees });
  } catch (error) { next(error); }
});

router.post("/", requireRole("company_admin"), async (req, res, next) => {
  try {
    const input = z.object({
      fullName: z.string().trim().min(2).max(100),
      email: z.string().email(),
      department: z.string().trim().max(80).optional(),
      designation: z.string().trim().max(80).optional()
    }).parse(req.body);
    const Employee = getEmployeeModel(req.tenantDb);
    const employee = await Employee.create(input);
    res.status(201).json({ employee });
  } catch (error) {
    if (error?.name === "ZodError") return res.status(400).json({ message: "Invalid employee details.", errors: error.issues });
    next(error);
  }
});

export default router;
