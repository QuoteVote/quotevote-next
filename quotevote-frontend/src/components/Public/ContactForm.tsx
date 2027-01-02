"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@apollo/client/react";
import { SEND_CONTACT_MESSAGE_MUTATION } from "@/graphql/mutations";
import { publicFormError } from "@/lib/utils/publicFormError";
import { contactSchema, type ContactFormData } from "@/lib/validation/contactSchema";
import type { ContactFormProps } from "@/types/access";

/** Emails a visitor's message to the Quote.Vote team (#945). Nothing else is recorded. */
export function ContactForm({ id }: ContactFormProps) {
  const [sent, setSent] = useState(false);
  const [sendMessage] = useMutation(SEND_CONTACT_MESSAGE_MUTATION);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    defaultValues: { email: "", message: "" },
  });

  const onSubmit = async (values: ContactFormData) => {
    setSent(false);
    try {
      await sendMessage({ variables: values });
      reset();
      setSent(true);
    } catch (err) {
      // What they wrote stays in the form, so they can try again.
      setError("root", {
        message: publicFormError(err, "We couldn’t send your message. Please try again later."),
      });
    }
  };

  const emailId = `${id}-email`;
  const messageId = `${id}-message`;
  return (
    <form
      onSubmit={(event) => {
        setSent(false);
        void handleSubmit(onSubmit)(event);
      }}
      noValidate
      aria-label="Contact us"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={emailId} className="qv-auth-label">
          Email address
        </label>
        <input
          id={emailId}
          type="email"
          autoComplete="email"
          aria-required="true"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? `${emailId}-error` : undefined}
          className="qv-auth-input"
          {...register("email")}
        />
        {errors.email && (
          <p id={`${emailId}-error`} role="alert" className="qv-auth-err">
            {errors.email.message}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={messageId} className="qv-auth-label">
          Message
        </label>
        <textarea
          id={messageId}
          rows={5}
          aria-required="true"
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? `${messageId}-error` : undefined}
          className="qv-auth-input h-auto! min-h-[132px] resize-y py-3! leading-[1.5]!"
          {...register("message")}
        />
        {errors.message && (
          <p id={`${messageId}-error`} role="alert" className="qv-auth-err">
            {errors.message.message}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={isSubmitting}
        className="qv-auth-btn qv-auth-btn-blue self-start"
      >
        {isSubmitting ? "Sending…" : "Send message"}
      </button>
      {errors.root && (
        <p role="alert" className="qv-auth-err">
          {errors.root.message}
        </p>
      )}
      {sent && (
        <p role="status" className="m-0 text-[13px] font-semibold text-[var(--pub-green)]">
          Thank you! Your message was sent to the Quote.Vote team.
        </p>
      )}
    </form>
  );
}
