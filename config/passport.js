import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import bcrypt from "bcrypt";
import prisma from "./prisma.js";

passport.use(
  new LocalStrategy(async (username, password, done) => {
    try {
    // 1. Find user in database
    const user = await prisma.user.findUnique({
        where: {
            username: username
        }
    })

    // 2. If user does not exist, fail login
    if (!user) {
        return done(null, false, { message: "Invalid username or password" })
    }

    // 3. Compare submitted password with stored password hash
    const passwordsMatch = await bcrypt.compare(password, user.password);

    // 4. If password is wrong, fail login
    if (!passwordsMatch) {
        return done(null, false, { message: "Invalid username or password" })
    }

    // 5. If everything is correct, return the user
    return done(null, user)
    } catch (error) {
      return done(error)

    }
  })
);

passport.serializeUser((user, done) => {
  done(null, user.id);
});


passport.deserializeUser(async (id, done) => {
  try {
    const user = await prisma.user.findUnique({
        where: {
            id: id
        }
    });

    if (!user) {
      return done(null, false);
    }

    return done(null, user);

  } catch (error) {
    return done(error);
  }
});

export default passport;
