namespace NSP.Portfolio.Server;

internal sealed record IndexMetadata(string Name,int Position,bool HasOverlay=false);

// Pure differential decision, shared by both database providers. Record/string
// equality is ordinal; SQL predicates independently enforce exact identity.
internal static class WorkspaceIndexDiff
{
    internal static bool NeedsWrite<TKey>(IReadOnlyDictionary<TKey,IndexMetadata> existing,TKey key,IndexMetadata desired) where TKey:notnull
        =>!existing.TryGetValue(key,out var prior)||prior!=desired;

    internal static void Verify<TKey>(IReadOnlyDictionary<TKey,IndexMetadata> expected,IReadOnlyDictionary<TKey,IndexMetadata> actual) where TKey:notnull
    {
        if(expected.Count!=actual.Count||expected.Any(row=>NeedsWrite(actual,row.Key,row.Value)))
            throw new InvalidDataException("Relational index metadata does not match the workspace snapshot. Transaction refused.");
    }
}
