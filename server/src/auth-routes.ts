import { addAudit, authError, body, createSession, deleteSession, error, id, isOrgUser, json, numberValue, publicUser, readCookies, requireUser, sessionDurationForRole, store, stringValue, userFromRequest, type ApiRouteContext, type DemoUser } from "./api-context";
import type { AuditEvent, Campaign, Contribution, FundraisingProfile, Member, MpesaAccount, Organisation, Plan, Participant, Pledge, Subscription } from "./types";
import { isStrongPassword, strongPasswordMessage } from "./password-rules";
import { databaseEnabled } from "./api-context";
import { prisma } from "./config/prisma";
import {
  hashInvitationToken,
  MembershipError,
  registerInvitedMember,
  registerOrganisationAdmin,
  validateOrganisationInvitation,
} from "./membership-service";
import { OAuth2Client } from "google-auth-library";
import { createHash, randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { sendEmailVerificationCode, sendPasswordResetEmail } from "./email-service";
import { sessions } from "./api-context";
import type { Prisma } from "@prisma/client";

const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
const EMAIL_CODE_RESEND_DELAY_MS = 60 * 1000;
const EMAIL_CODE_MAX_ATTEMPTS = 5;
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const PASSWORD_RESET_RESEND_DELAY_MS = 60 * 1000;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;
const PASSWORD_RESET_GENERIC_MESSAGE =
  "If an account exists for this email, we have sent a password reset link and code.";
const INVALID_PASSWORD_RESET_MESSAGE =
  "The reset link or code is invalid or has expired. Request a new reset email and try again.";

function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

type PendingRegistration = {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  invitationTokenHash?: string;
  organisationName?: string;
  organisationType?: string;
};

function isPendingRegistration(value: unknown): value is PendingRegistration {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return typeof data.name === "string" &&
    typeof data.email === "string" &&
    typeof data.phone === "string" &&
    typeof data.passwordHash === "string" &&
    (data.invitationTokenHash === undefined || typeof data.invitationTokenHash === "string") &&
    (data.organisationName === undefined || typeof data.organisationName === "string") &&
    (data.organisationType === undefined || typeof data.organisationType === "string");
}

function tooSoonToResend(createdAt: Date) {
  return Date.now() - createdAt.getTime() < EMAIL_CODE_RESEND_DELAY_MS;
}

function isBcryptHash(value: string) {
  return /^\$2[aby]\$/.test(value);
}

function canUseGoogleSignIn(role: DemoUser["role"]) {
  return role === "MEMBER" || role === "ORGANISATION_ADMIN";
}

async function createPendingAccount(data: PendingRegistration): Promise<DemoUser> {
  if (data.invitationTokenHash) {
    return registerInvitedMember({
      invitationTokenHash: data.invitationTokenHash,
      name: data.name,
      email: data.email,
      phone: data.phone,
      password: data.passwordHash,
    });
  }

  const organisationName = data.organisationName?.trim();
  if (!organisationName)
    throw new Error("An organisation name is required to complete account creation.");
  const [firstName, ...lastNameParts] = data.name.trim().split(/\s+/);
  const organisation: Organisation = {
    id: id("o"),
    name: organisationName,
    slug: `${organisationName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now().toString(36)}`,
    type: data.organisationType || "Community organisation",
    description: "",
    email: data.email,
    phone: data.phone,
    website: "",
    country: "Kenya",
    city: "",
    address: "",
    status: "ACTIVE",
    createdAt: new Date().toISOString().slice(0, 10),
  };
  const memberId = id("m");
  const member: Member = {
    id: memberId,
    name: data.name,
    email: data.email,
    phone: data.phone,
    role: "ADMIN",
    status: "ACTIVE",
    joinedAt: new Date().toISOString().slice(0, 10),
  };
  const user: DemoUser = {
    id: id("u"),
    email: data.email,
    firstName,
    lastName: lastNameParts.join(" "),
    role: "ORGANISATION_ADMIN",
    password: data.passwordHash,
    orgId: organisation.id,
    memberId,
  };

  await registerOrganisationAdmin(user, member, organisation);
  store.organisations.push(organisation);
  store.members.push(member);
  store.users.push(user);
  return user;
}

async function sendVerificationCode(email: string, name: string, code: string) {
  try {
    await sendEmailVerificationCode(email, name, code);
  } catch (cause) {
    console.error("Unable to send email verification code.", cause);
    throw cause;
  }
}

export async function handleAuthRoutes(context: ApiRouteContext): Promise<Response | undefined> {
  const { request, url, path, parts, method, setCookie } = context;
  void url;
  if (method === "POST" && path === "auth/login") {
const input = await body(request);
const email = stringValue(input.email).toLowerCase();
const password = stringValue(input.password);
  const storedAccount = databaseEnabled
    ? await prisma.appUser.findUnique({ where: { email } })
    : null;
  const user = storedAccount
    ? {
        id: storedAccount.id,
        email: storedAccount.email,
        password: storedAccount.password,
        firstName: storedAccount.firstName,
        lastName: storedAccount.lastName,
        role: storedAccount.role as DemoUser["role"],
        orgId: storedAccount.orgId ?? undefined,
        memberId: storedAccount.memberId ?? undefined,
      }
    : store.users.find(
        (item) => item.email.toLowerCase() === email && item.password === password,
      );
  if (!user) return error("Invalid email or password.", 401);
  const passwordMatches = isBcryptHash(user.password)
    ? await bcrypt.compare(password, user.password)
    : user.password === password;
  if (!passwordMatches) return error("Invalid email or password.", 401);
  const localUserIndex = store.users.findIndex((item) => item.id === user.id);
  if (localUserIndex < 0) store.users.push(user);
  else store.users[localUserIndex] = user;
  const sessionId = crypto.randomUUID();
  await createSession(sessionId, user, Date.now() + sessionDurationForRole(user.role));
return json({ success: true, data: { user: publicUser(user) } }, 200, {
  "set-cookie": setCookie(sessionId, user.role),
});
  }

  if (method === "POST" && path === "auth/google") {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId)
      return error("Google sign-in is not configured on the server.", 503);
    if (!databaseEnabled)
      return error("Google member sign-in requires the configured PostgreSQL database.", 503);

    const input = await body(request);
    const credential = stringValue(input.credential);
    if (!credential) return error("A Google credential is required.", 400);

    let payload;
    try {
      const ticket = await new OAuth2Client(clientId).verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (cause) {
      console.error("Google ID token verification failed.", cause);
      return error("Google sign-in could not be verified. Please try again.", 401);
    }

    if (!payload?.sub || !payload.email || payload.email_verified !== true)
      return error("Use a Google account with a verified email address.", 401);

    const email = payload.email.toLowerCase();
    let account = await prisma.appUser.findUnique({
      where: { googleSubject: payload.sub },
    });

    if (!account) {
      const existing = await prisma.appUser.findUnique({ where: { email } });
      if (existing) {
        if (!canUseGoogleSignIn(existing.role as DemoUser["role"]))
          return error("Google sign-in is available for members and existing organisation administrators.", 403);
        if (existing.googleSubject && existing.googleSubject !== payload.sub)
          return error("This account is linked to a different Google account.", 409);
        try {
          account = await prisma.appUser.update({
            where: { id: existing.id },
            data: { googleSubject: payload.sub },
          });
        } catch (cause) {
          if (cause instanceof Error && "code" in cause && cause.code === "P2002")
            return error("This Google account is already linked to another account.", 409);
          throw cause;
        }
      } else {
        const invitationToken = stringValue(input.invitationToken);
        const name = stringValue(payload.name) ||
          [payload.given_name, payload.family_name].filter(Boolean).join(" ");
        const phone = stringValue(input.phone);
        if (!invitationToken)
          return error("A valid organisation invitation is required to create a member account.", 400);
        if (name.trim().length < 2)
          return error("Google did not provide a usable name for this account.", 400);
        if (!phone)
          return error("Enter your phone number to create a member account.", 400);
        try {
          await registerInvitedMember({
            invitationToken,
            name,
            email,
            phone,
            password: await bcrypt.hash(randomBytes(32).toString("base64url"), 12),
            googleSubject: payload.sub,
          });
          account = await prisma.appUser.findUnique({ where: { email } });
        } catch (cause) {
          if (cause instanceof MembershipError) return error(cause.message, cause.status, cause.details);
          if (cause instanceof Error && "code" in cause && cause.code === "P2002")
            return error("This Google account or email is already linked to an account.", 409);
          throw cause;
        }
      }
    }

    if (!account)
      return error("Unable to load the account after Google sign-in.", 500);
    if (!canUseGoogleSignIn(account.role as DemoUser["role"]))
      return error("Google sign-in is available for members and existing organisation administrators.", 403);
    const safeUser: DemoUser = {
      id: account.id,
      email: account.email,
      password: account.password,
      firstName: account.firstName,
      lastName: account.lastName,
      role: account.role as DemoUser["role"],
      ...(account.orgId ? { orgId: account.orgId } : {}),
      ...(account.memberId ? { memberId: account.memberId } : {}),
    };
    const localUserIndex = store.users.findIndex((item) => item.id === safeUser.id);
    if (localUserIndex < 0) store.users.push(safeUser);
    else store.users[localUserIndex] = safeUser;
    const sessionId = crypto.randomUUID();
    await createSession(sessionId, safeUser, Date.now() + sessionDurationForRole(safeUser.role));
    return json({ success: true, data: { user: publicUser(safeUser) } }, 200, {
      "set-cookie": setCookie(sessionId, safeUser.role),
    });
  }

  if (method === "POST" && path === "auth/register") {
    const input = await body(request);
    const name = stringValue(input.name);
    const email = stringValue(input.email).toLowerCase();
    const password = stringValue(input.password ?? input.pw);
    const phone = stringValue(input.phone);
    const invitationToken = stringValue(input.invitationToken);
    const organisationName = stringValue(input.organisationName);
    const organisationType = stringValue(input.organisationType);
    if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email) || !isStrongPassword(password))
      return error(`Name, valid email, and ${strongPasswordMessage}`);
    if (!invitationToken && organisationName.length < 2)
      return error("An organisation invitation is required to register as a member.", 400);
    if (!databaseEnabled)
      return error("Email verification requires the configured PostgreSQL database.", 503);
    if (store.users.some((item) => item.email.toLowerCase() === email) ||
      await prisma.appUser.findUnique({ where: { email } }))
      return error("An account with that email already exists.", 409);

    let invitationTokenHash: string | undefined;
    if (invitationToken) {
      try {
        const invitation = await validateOrganisationInvitation(invitationToken);
        if (invitation.invitedEmail && invitation.invitedEmail.toLowerCase() !== email)
          return error("This invitation was issued to a different email address.", 403);
        invitationTokenHash = hashInvitationToken(invitationToken);
      } catch (cause) {
        if (cause instanceof MembershipError) return error(cause.message, cause.status, cause.details);
        throw cause;
      }
    }

    const existingVerification = await prisma.emailVerification.findUnique({ where: { email } });
    if (existingVerification && tooSoonToResend(existingVerification.createdAt))
      return error("A verification code was just sent. Check your email or wait a minute before requesting another.", 429);

    const code = String(randomInt(100_000, 1_000_000));
    const codeHash = await bcrypt.hash(code, 10);
    const passwordHash = await bcrypt.hash(password, 12);
    const data: PendingRegistration = {
      name,
      email,
      phone,
      passwordHash,
      ...(invitationTokenHash ? { invitationTokenHash } : {}),
      ...(!invitationToken ? { organisationName, organisationType } : {}),
    };
    const verificationId = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EMAIL_CODE_TTL_MS);
    await prisma.emailVerification.upsert({
      where: { email },
      create: {
        id: verificationId,
        email,
        codeHash,
        expiresAt,
        attempts: 0,
        data: data as Prisma.InputJsonValue,
      },
      update: {
        id: verificationId,
        codeHash,
        expiresAt,
        attempts: 0,
        data: data as Prisma.InputJsonValue,
        createdAt: now,
      },
    });
    try {
      await sendVerificationCode(email, name, code);
    } catch {
      await prisma.emailVerification.deleteMany({ where: { email, id: verificationId } });
      return error("We could not send your verification email. Please try again later.", 503);
    }
    return json({
      success: true,
      data: { verificationRequired: true, email, expiresAt: expiresAt.toISOString() },
    }, 202);
  }

  if (method === "POST" && path === "auth/register/resend") {
    if (!databaseEnabled)
      return error("Email verification requires the configured PostgreSQL database.", 503);
    const input = await body(request);
    const email = stringValue(input.email).toLowerCase();
    const verification = await prisma.emailVerification.findUnique({ where: { email } });
    if (!verification || verification.expiresAt <= new Date())
      return error("Your verification request has expired. Submit the registration form again.", 410);
    if (tooSoonToResend(verification.createdAt))
      return error("Please wait a minute before requesting another code.", 429);
    if (!isPendingRegistration(verification.data))
      return error("The pending registration is invalid. Submit the registration form again.", 500);

    const code = String(randomInt(100_000, 1_000_000));
    const codeHash = await bcrypt.hash(code, 10);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EMAIL_CODE_TTL_MS);
    const updated = await prisma.emailVerification.updateMany({
      where: { id: verification.id, createdAt: verification.createdAt },
      data: { codeHash, expiresAt, attempts: 0, createdAt: now },
    });
    if (updated.count !== 1)
      return error("The verification request changed. Please try again.", 409);
    try {
      await sendVerificationCode(email, verification.data.name, code);
    } catch {
      await prisma.emailVerification.deleteMany({ where: { id: verification.id, codeHash } });
      return error("We could not send your verification email. Please try again later.", 503);
    }
    return json({ success: true, data: { email, expiresAt: expiresAt.toISOString() } });
  }

  if (method === "POST" && path === "auth/verify-email") {
    if (!databaseEnabled)
      return error("Email verification requires the configured PostgreSQL database.", 503);
    const input = await body(request);
    const email = stringValue(input.email).toLowerCase();
    const code = stringValue(input.code);
    if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{6}$/.test(code))
      return error("Enter the email address and six-digit verification code.", 400);

    const verification = await prisma.emailVerification.findUnique({ where: { email } });
    if (!verification)
      return error("No pending verification was found. Submit the registration form again.", 404);
    if (verification.expiresAt <= new Date()) {
      await prisma.emailVerification.deleteMany({ where: { id: verification.id } });
      return error("Your verification code expired. Submit the registration form again.", 410);
    }
    if (verification.attempts >= EMAIL_CODE_MAX_ATTEMPTS)
      return error("Too many incorrect codes. Request a new verification code.", 429);
    if (!(await bcrypt.compare(code, verification.codeHash))) {
      await prisma.emailVerification.updateMany({
        where: { id: verification.id, attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      return error("That verification code is incorrect.", 400);
    }
    if (!isPendingRegistration(verification.data))
      return error("The pending registration is invalid. Submit the registration form again.", 500);

    const claimed = await prisma.emailVerification.updateMany({
      where: {
        id: verification.id,
        codeHash: verification.codeHash,
        attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS },
        expiresAt: { gt: new Date() },
      },
      data: { attempts: EMAIL_CODE_MAX_ATTEMPTS },
    });
    if (claimed.count !== 1)
      return error("This code has already been used or expired. Request a new code.", 409);

    let user: DemoUser;
    try {
      user = await createPendingAccount(verification.data);
    } catch (cause) {
      if (cause instanceof MembershipError)
        return error(cause.message, cause.status, cause.details);
      if (cause instanceof Error && "code" in cause && cause.code === "P2002")
        return error("An account with that email already exists. Please log in.", 409);
      throw cause;
    }
    await prisma.emailVerification.deleteMany({ where: { id: verification.id } });
    const sessionId = crypto.randomUUID();
    await createSession(sessionId, user, Date.now() + sessionDurationForRole(user.role));
    return json({ success: true, data: { user: publicUser(user) } }, 201, {
      "set-cookie": setCookie(sessionId, user.role),
    });
  }

  if (method === "GET" && path === "auth/me") {
const user = requireUser(request);
return user
  ? json({ success: true, data: { user: publicUser(user) } })
  : error("Authentication required.", 401);
  }
  if (method === "POST" && path === "auth/logout") {
const sessionId = readCookies(request).fundraise_session;
if (sessionId) await deleteSession(sessionId);
return json({ success: true }, 200, {
  "set-cookie": "fundraise_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
});
  }
 if (method === "POST" && path === "auth/forgot-password") {
   if (!databaseEnabled)
     return error("Password reset requires the configured PostgreSQL database.", 503);

   const input = await body(request);
   const email = stringValue(input.email).trim().toLowerCase();
   if (!/^\S+@\S+\.\S+$/.test(email))
     return error("Enter a valid email address.", 400);

   const account = await prisma.appUser.findUnique({
     where: { email },
     select: { id: true, email: true, firstName: true, lastName: true },
   });
   if (!account)
     return json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE }, 202);

   const existingReset = await prisma.passwordReset.findUnique({
     where: { userId: account.id },
     select: { createdAt: true },
   });
   if (
     existingReset &&
     Date.now() - existingReset.createdAt.getTime() < PASSWORD_RESET_RESEND_DELAY_MS
   )
     return json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE }, 202);

   const token = randomBytes(32).toString("base64url");
   const code = String(randomInt(100_000, 1_000_000));
   const tokenHash = hashResetToken(token);
   const codeHash = await bcrypt.hash(code, 10);
   const now = new Date();
   const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
   const resetId = crypto.randomUUID();

   await prisma.passwordReset.upsert({
     where: { userId: account.id },
     create: {
       id: resetId,
       userId: account.id,
       tokenHash,
       codeHash,
       attempts: 0,
       expiresAt,
       createdAt: now,
     },
     update: {
       id: resetId,
       tokenHash,
       codeHash,
       attempts: 0,
       expiresAt,
       createdAt: now,
     },
   });

   try {
     const publicOrigin = process.env.PUBLIC_APP_URL?.trim() || "https://fundr.co.ke";
     const resetUrl = new URL("/reset-password", publicOrigin);
     resetUrl.hash = new URLSearchParams({ token }).toString();
     await sendPasswordResetEmail(
       account.email,
       [account.firstName, account.lastName].filter(Boolean).join(" ") || account.email,
       code,
       resetUrl.toString(),
     );
   } catch (cause) {
     console.error("Unable to send password reset email.", cause);
     await prisma.passwordReset.deleteMany({ where: { id: resetId, userId: account.id } });
   }

   return json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE }, 202);
 }
 if (method === "POST" && path === "auth/verify-password-reset") {
   if (!databaseEnabled)
     return error("Password reset requires the configured PostgreSQL database.", 503);

   const input = await body(request);
   const email = stringValue(input.email).trim().toLowerCase();
   const code = stringValue(input.code).trim();
   if (!/^\S+@\S+\.\S+$/.test(email) || !/^\d{6}$/.test(code))
     return error("Enter your email address and the six-digit reset code.", 400);

   const account = await prisma.appUser.findUnique({
     where: { email },
     select: { id: true },
   });
   const reset = account
     ? await prisma.passwordReset.findUnique({ where: { userId: account.id } })
     : null;
   if (!reset)
     return error(INVALID_PASSWORD_RESET_MESSAGE, 400);
   if (reset.expiresAt <= new Date()) {
     await prisma.passwordReset.deleteMany({ where: { id: reset.id } });
     return error(INVALID_PASSWORD_RESET_MESSAGE, 410);
   }
   if (reset.attempts >= PASSWORD_RESET_MAX_ATTEMPTS)
     return error(INVALID_PASSWORD_RESET_MESSAGE, 400);
   if (!(await bcrypt.compare(code, reset.codeHash))) {
     await prisma.passwordReset.updateMany({
       where: {
         id: reset.id,
         attempts: { lt: PASSWORD_RESET_MAX_ATTEMPTS },
         expiresAt: { gt: new Date() },
       },
       data: { attempts: { increment: 1 } },
     });
     return error(INVALID_PASSWORD_RESET_MESSAGE, 400);
   }

   return json({ success: true, data: { email } });
 }
 if (method === "POST" && path === "auth/reset-password") {
   if (!databaseEnabled)
     return error("Password reset requires the configured PostgreSQL database.", 503);

   const input = await body(request);
   const token = stringValue(input.token).trim();
   const email = stringValue(input.email).trim().toLowerCase();
   const code = stringValue(input.code).trim();
   const password = stringValue(input.password);
   if (!isStrongPassword(password))
     return error(strongPasswordMessage, 400);
   if ((!token && !/^\S+@\S+\.\S+$/.test(email)) || (!token && !/^\d{6}$/.test(code)))
     return error("Use the reset link or enter the email address and six-digit reset code.", 400);

   const reset = token
     ? await prisma.passwordReset.findUnique({
         where: { tokenHash: hashResetToken(token) },
       })
     : await (async () => {
         const account = await prisma.appUser.findUnique({
           where: { email },
           select: { id: true },
         });
         return account
           ? prisma.passwordReset.findUnique({ where: { userId: account.id } })
           : null;
       })();
   if (!reset)
     return error(INVALID_PASSWORD_RESET_MESSAGE, 400);
   if (reset.expiresAt <= new Date()) {
     await prisma.passwordReset.deleteMany({ where: { id: reset.id } });
     return error(INVALID_PASSWORD_RESET_MESSAGE, 410);
   }
   if (!token) {
     if (reset.attempts >= PASSWORD_RESET_MAX_ATTEMPTS)
       return error(INVALID_PASSWORD_RESET_MESSAGE, 400);
     if (!(await bcrypt.compare(code, reset.codeHash))) {
       await prisma.passwordReset.updateMany({
         where: {
           id: reset.id,
           attempts: { lt: PASSWORD_RESET_MAX_ATTEMPTS },
           expiresAt: { gt: new Date() },
         },
         data: { attempts: { increment: 1 } },
       });
       return error(INVALID_PASSWORD_RESET_MESSAGE, 400);
     }
   }

   const passwordHash = await bcrypt.hash(password, 12);
   const now = new Date();
   const updated = await prisma.$transaction(async (transaction) => {
     const consumed = await transaction.passwordReset.deleteMany({
       where: {
         id: reset.id,
         ...(token ? { tokenHash: reset.tokenHash } : { codeHash: reset.codeHash }),
         expiresAt: { gt: now },
         ...(!token ? { attempts: { lt: PASSWORD_RESET_MAX_ATTEMPTS } } : {}),
       },
     });
     if (consumed.count !== 1) return false;

     await transaction.appUser.update({
       where: { id: reset.userId },
       data: { password: passwordHash },
     });
     await transaction.session.deleteMany({ where: { userId: reset.userId } });
     return true;
   });
   if (!updated)
     return error("This reset request has already been used or expired. Request a new reset email.", 409);

   for (const [sessionId, session] of sessions) {
     if (session.userId === reset.userId) sessions.delete(sessionId);
   }
   const storedUser = store.users.find((user) => user.id === reset.userId);
   if (storedUser) storedUser.password = passwordHash;

   return json({ success: true, message: "Password reset successfully." });
 }

  return undefined;
}
