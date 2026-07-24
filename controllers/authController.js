import bcrypt from "bcrypt";
import { body, validationResult } from "express-validator";
import prisma from "../config/prisma.js";
import passport from "passport";

export const validateUser = [
    body("username")
    .notEmpty()
    .isLength({min: 3, max:10})
    .withMessage("Username length must be between 3 and 10 characters"),

    body("password")
    .notEmpty(),

    body("confirmPassword")
    .notEmpty()
    .custom((value, { req }) => {
    if (value !== req.body.password) {
      throw new Error("Passwords do not match");
    }

    return true;
  })
]

export function renderSignup(req, res) {
    res.render("signup")
}

export async function createUser(req, res) {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.render("signup", {
            errors: errors.array(),
            user: req.body,
        });
    }

    const { username, password } = req.body;

    const existingUser = await prisma.user.findUnique({
        where: {
            username,
        },
    });

    if (existingUser) {
        return res.render("signup", {
            errors: [{ msg: "Username already exists." }],
            user: req.body,
        });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.create({
        data: {
            username,
            password: hashedPassword,
        },
    })

    res.redirect("/login");
}

export function renderLogin(req, res) {
    res.render("index")
}

export function loginUser(req, res, next) {
    passport.authenticate("local", {
    successRedirect: "/viewFiles",
    failureRedirect: "/login",
  })(req, res, next)
}



export function logoutUser(req, res) {
    req.logout((error) => {
        if (error) {
            return res.status(500).send("Could not log out.");
        }

        res.redirect("/login");
    });
}
