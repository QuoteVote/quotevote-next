import { z } from "zod";
import { MAX_CONTACT_MESSAGE_LENGTH } from "@/lib/constants/publicForms";
import { requestAccessEmailField } from "@/lib/validation/requestAccessSchema";

/** The About page's contact form (#945). */
export const contactSchema = z.object({
  email: requestAccessEmailField,
  message: z
    .string()
    .trim()
    .min(1, "Please enter a message")
    .max(
      MAX_CONTACT_MESSAGE_LENGTH,
      `Please keep your message under ${MAX_CONTACT_MESSAGE_LENGTH} characters`
    ),
});

export type ContactFormData = z.infer<typeof contactSchema>;
