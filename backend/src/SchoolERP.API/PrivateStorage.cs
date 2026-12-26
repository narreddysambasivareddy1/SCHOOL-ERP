namespace SchoolERP.API;

/// <summary>
/// One place that decides where private uploads (diary scans, registration documents) live.
/// Default is "private-uploads" next to the application. Set the Storage__Root environment variable
/// to move it to any mounted disk: a local folder, a network share, or a cloud volume mounted into the container.
/// </summary>
public static class PrivateStorage
{
    public static string Root(IWebHostEnvironment env)
    {
        var configured = Environment.GetEnvironmentVariable("Storage__Root");
        return string.IsNullOrWhiteSpace(configured)
            ? Path.Combine(env.ContentRootPath, "private-uploads")
            : configured.Trim();
    }
}
