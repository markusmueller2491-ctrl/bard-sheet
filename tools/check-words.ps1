# Reads words (one per line) and writes the ones Windows' English spell checker does not know.
param([string]$In, [string]$Out)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
[ComImport, Guid("B7C82D61-FBE8-4B47-9B27-6C0D2E0DE0A3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISpellingError { uint StartIndex(); uint Length(); int CorrectiveAction(); }
[ComImport, Guid("803E3BD4-2828-4410-8290-418D1D73C762"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IEnumSpellingError { [PreserveSig] int Next([MarshalAs(UnmanagedType.IUnknown)] out object e); }
[ComImport, Guid("B6FD0B71-E2BC-4653-8D05-F197E412770B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISpellChecker { [return: MarshalAs(UnmanagedType.LPWStr)] string LanguageTag(); IEnumSpellingError Check([MarshalAs(UnmanagedType.LPWStr)] string text); }
[ComImport, Guid("8E018A9D-2415-4677-BF08-794EA61F94BB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISpellCheckerFactory { [return: MarshalAs(UnmanagedType.IUnknown)] object SupportedLanguages(); [return: MarshalAs(UnmanagedType.Bool)] bool IsSupported([MarshalAs(UnmanagedType.LPWStr)] string tag); ISpellChecker CreateSpellChecker([MarshalAs(UnmanagedType.LPWStr)] string tag); }
public static class Speller {
  public static List<string> Unknown(string[] words) {
    var f = (ISpellCheckerFactory)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("7AB36653-1796-484B-BDFA-E74F1DB7C1DC")));
    var c = f.CreateSpellChecker("en-US"); var bad = new List<string>(); object e;
    foreach (var w in words) if (c.Check(w).Next(out e) == 0) bad.Add(w);
    return bad;
  }
}
'@
[IO.File]::WriteAllLines($Out, [Speller]::Unknown([IO.File]::ReadAllLines($In)))
