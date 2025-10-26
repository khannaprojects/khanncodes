const { z } = require('zod');

const { ensureRegistered, listJobDefinitions } = require('../jobs/jobRegistry');

ensureRegistered();

const definitions = listJobDefinitions();
const jobDefinitionsByType = new Map(definitions.map((definition) => [definition.type, definition]));

const jobOptionsSchema = z
  .object({
    priority: z.number().int().optional(),
    delay: z.number().int().min(0).optional(),
    attempts: z.number().int().min(1).max(10).optional()
  })
  .optional();

const createJobSchema = z
  .object({
    type: z.string().min(1, 'Job type is required'),
    payload: z.unknown().optional(),
    metadata: z.record(z.any()).optional(),
    options: jobOptionsSchema
  })
  .superRefine((data, ctx) => {
    const definition = jobDefinitionsByType.get(data.type);

    if (!definition) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Unsupported job type',
        path: ['type']
      });
      return;
    }

    if (typeof data.payload === 'undefined') {
      data.payload = {};
    }

    if (definition.payloadSchema) {
      const payloadResult = definition.payloadSchema.safeParse(data.payload || {});

      if (!payloadResult.success) {
        payloadResult.error.issues.forEach((issue) => {
          ctx.addIssue({
            ...issue,
            path: ['payload', ...(issue.path || [])]
          });
        });
      } else {
        data.payload = payloadResult.data;
      }
    }
  });

module.exports = {
  createJobSchema
};
