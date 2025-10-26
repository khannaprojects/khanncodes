const { z } = require('zod');

const emailField = z.string().email('A valid email address is required');

const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be less than 128 characters long')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

const nameField = z.string().min(1, 'Name is required').max(120, 'Name is too long');

const signupSchema = z.object({
  email: emailField,
  password: passwordField,
  name: nameField
});

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required')
});

const passwordResetRequestSchema = z.object({
  email: emailField
});

module.exports = {
  signupSchema,
  loginSchema,
  passwordResetRequestSchema
};
