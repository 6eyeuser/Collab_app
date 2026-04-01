import { getAuth } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface AuthRequest extends Request {
  userId?: string;
  dbUserId?: string;
  userName?: string;
  userEmail?: string;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const auth = getAuth(req);
  const clerkUserId = auth?.userId;

  if (!clerkUserId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const users = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkUserId)).limit(1);
  if (users.length > 0) {
    const user = users[0];
    req.dbUserId = user.id;
    req.userId = clerkUserId;
    req.userName = user.name;
    req.userEmail = user.email;
  } else {
    req.userId = clerkUserId;
    req.dbUserId = clerkUserId;
  }

  next();
}

export async function upsertUser(clerkId: string, email: string, name: string) {
  const existing = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (existing.length > 0) {
    await db.update(usersTable)
      .set({ email, name, updatedAt: new Date() })
      .where(eq(usersTable.clerkId, clerkId));
    return existing[0];
  } else {
    const newUser = {
      id: clerkId,
      clerkId,
      email,
      name,
    };
    await db.insert(usersTable).values(newUser);
    return newUser;
  }
}
