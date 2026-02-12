import { spawn } from "child_process";

const SUBDOMAIN = "commeta-dev";
const TUNNEL_URL = `https://${SUBDOMAIN}.loca.lt`;

async function main() {
  // Start Next.js dev server
  const next = spawn("npm", ["run", "dev"], {
    stdio: "inherit",
    shell: true,
  });

  // Wait for Next.js to start
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Start localtunnel
  const lt = spawn("lt", ["--port", "3000", "--subdomain", SUBDOMAIN], {
    shell: true,
  });

  lt.stdout.on("data", async (data) => {
    const output = data.toString().trim();
    if (output.includes("your url is:")) {
      let ip = "";
      try {
        const res = await fetch("https://loca.lt/mytunnelpassword");
        ip = (await res.text()).trim();
      } catch {}
      console.log("\n" + "=".repeat(60));
      console.log("🌐 TUNNEL URL:", TUNNEL_URL);
      console.log(
        "📋 Callback URL:",
        `${TUNNEL_URL}/api/auth/twitter/callback`,
      );
      if (ip) console.log("🔑 Tunnel Password:", ip);
      console.log("=".repeat(60) + "\n");
    }
  });

  lt.stderr.on("data", (data) => {
    console.error(data.toString());
  });

  // Handle cleanup
  process.on("SIGINT", () => {
    console.log("\nShutting down...");
    lt.kill();
    next.kill();
    process.exit(0);
  });
}

main().catch(console.error);
