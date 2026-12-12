import { redirect } from "next/navigation";

// Short link for learners who already have an account: zivarukah.com/login → ZEC learner sign in.
export default function LoginShort() {
  redirect("/zec/login");
}
