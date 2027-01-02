"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { PrimaryButton, TextField } from "./fields";

/**
 * Placeholder login: lets everyone in, and neither checks, stores nor sends the details.
 * The inputs have no `name`, so a submit before the page's scripts have loaded can't
 * put the password in the URL.
 */
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    router.push("/draft/");
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      <TextField type="email" label="Email" value={email} onChange={setEmail} />
      <TextField type="password" label="Password" value={password} onChange={setPassword} />
      <PrimaryButton type="submit">Sign in</PrimaryButton>
    </form>
  );
}
