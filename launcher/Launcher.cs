using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
[assembly: AssemblyInformationalVersion("__APP_VERSION__")]
[assembly: AssemblyTitle("DevOps Explorer")]
[assembly: AssemblyProduct("DevOps Explorer")]
[assembly: AssemblyCompany("Engin Soysal")]
[assembly: AssemblyCopyright("Copyright 2026 Engin Soysal. MIT License.")]
[assembly: AssemblyVersion("__APP_ASSEMBLY_VERSION__")]
[assembly: AssemblyFileVersion("__APP_ASSEMBLY_VERSION__")]
internal static class Launcher {
  [STAThread]
  private static void Main(string[] args) {
    string folder = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
    string executable = Path.Combine(folder, "DevOps Explorer.exe");
    if (!File.Exists(executable)) {
      MessageBox.Show("The app folder is missing. Extract the complete ZIP before starting DevOps Explorer.", "DevOps Explorer", MessageBoxButtons.OK, MessageBoxIcon.Error);
      return;
    }
    bool web = Array.IndexOf(args, "--web") >= 0;
    try { Process.Start(new ProcessStartInfo { FileName = executable, WorkingDirectory = folder, Arguments = web ? "--web" : "", UseShellExecute = false }); }
    catch (Exception e) { MessageBox.Show("Could not start DevOps Explorer: " + e.Message, "DevOps Explorer", MessageBoxButtons.OK, MessageBoxIcon.Error); }
  }
}
