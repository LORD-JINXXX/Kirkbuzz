
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "../models/User";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error(
      "JWT_SECRET is missing from environment variables"
    );
  }

  return secret;
}

const SALT_ROUNDS = 12;

interface SignupInput {
  name: string;
  email: string;
  password: string;
}

interface LoginInput {
  email: string;
  password: string;
}

function generateToken(
  userId: string,
  role: "fan" | "admin"
) {
  return jwt.sign(
    {
      sub: userId,
      role
    },
    getJwtSecret(),
    {
      expiresIn: "7d"
    }
  );
}

export async function signup(input: SignupInput) {
  const { name, email, password } = input;

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({
    email: normalizedEmail
  });

  if (existingUser) {
    throw new Error("Email already registered");
  }

  const passwordHash = await bcrypt.hash(
    password,
    SALT_ROUNDS
  );

  // Public registration always creates a fan.
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "fan"
  });

  const token = generateToken(user.id, user.role);

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
}

export async function login(input: LoginInput) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const user = await User.findOne({
    email: normalizedEmail
  }).select("+passwordHash");

  if (!user) {
    throw new Error("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw new Error("Invalid email or password");
  }

  const token = generateToken(user.id, user.role);

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
}



export async function getCurrentUser(userId: string) {
  const user = await User.findById(userId);

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

