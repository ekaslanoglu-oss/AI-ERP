// Compile on Windows with the installed .NET Framework C# compiler.
// SCM service wrapper; all ERP/DB semantics remain in the Node supervisor.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.ServiceProcess;
using System.Threading;

internal sealed class AdmasolService : ServiceBase
{
    private readonly string node, backend, pgBin;
    private Process child;
    private int stopping;
    private const string Name = "ADMASOL-ERP";

    private AdmasolService(string[] args)
    {
        ServiceName = Name;
        CanStop = true;
        CanShutdown = true;
        AutoLog = true;
        if (args.Length != 3) throw new ArgumentException("Service arguments invalid.");
        node = Path.GetFullPath(args[0]);
        backend = Path.GetFullPath(args[1]);
        pgBin = Path.GetFullPath(args[2]);
        if (!File.Exists(node) || !Directory.Exists(backend) || !Directory.Exists(pgBin))
            throw new ArgumentException("Installation paths unavailable.");
    }

    protected override void OnStart(string[] args)
    {
        // No use of cmd.exe, PowerShell, shell string interpolation or passwords.
        var start = new ProcessStartInfo {
            FileName = node,
            Arguments = "scripts/windows-service-host.js --scm",
            WorkingDirectory = backend,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        // Don't accidentally inherit database passwords, PG overrides, Node
        // preload flags or alternate .env values from a machine environment.
        var saved = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (string key in new [] {"SystemRoot","WINDIR","TEMP","TMP","USERPROFILE","APPDATA",
            "LOCALAPPDATA","HOMEDRIVE","HOMEPATH","COMPUTERNAME","USERNAME","USERDOMAIN","ProgramData","ProgramFiles","SystemDrive"})
        {
            string value = Environment.GetEnvironmentVariable(key);
            if (!String.IsNullOrEmpty(value)) saved[key] = value;
        }
        start.EnvironmentVariables.Clear();
        foreach (var pair in saved) start.EnvironmentVariables[pair.Key] = pair.Value;
        string system = Environment.GetFolderPath(Environment.SpecialFolder.System);
        start.EnvironmentVariables["PATH"] = pgBin + ";" + Path.GetDirectoryName(node) + ";" + system;
        child = new Process { StartInfo = start, EnableRaisingEvents = true };
        // Drain both streams, never write arbitrary app/tool output to a service
        // log, where a connection URI or technical document could leak.
        child.OutputDataReceived += delegate {};
        child.ErrorDataReceived += delegate {};
        child.Exited += delegate {
            if (Interlocked.CompareExchange(ref stopping, 0, 0) == 0)
                Environment.Exit(1); // SCM records an unexpected service failure.
        };
        if (!child.Start()) throw new InvalidOperationException("ERP host could not be launched.");
        child.BeginOutputReadLine();
        child.BeginErrorReadLine();
    }

    protected override void OnStop() { StopChild(); }
    protected override void OnShutdown() { StopChild(); }

    private void StopChild()
    {
        if (Interlocked.Exchange(ref stopping, 1) != 0) return;
        Process p = child;
        if (p == null) return;
        try {
            // EOF is private to this child; Node stops the scheduler,
            // drains active work and releases its own state locks.
            if (!p.HasExited) p.StandardInput.Close();
            while (!p.WaitForExit(4000))
            {
                // Never kill a restore or backup on a service-stop timeout.
                // System shutdown itself may impose an OS-level deadline.
                try { RequestAdditionalTime(30000); } catch (Exception) {}
            }
            if (p.ExitCode != 0) ExitCode = 1;
        }
        finally { p.Dispose(); child = null; }
    }

    public static void Main(string[] args)
    {
        ServiceBase.Run(new AdmasolService(args));
    }
}
