import { redirect } from "next/navigation";

// Home is the default page: any address that isn't a page in the app (old
// bookmarks to removed pages, typos, stale home-screen shortcuts) opens Home.
export default function UnknownPage() {
  redirect("/");
}
