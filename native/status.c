/* A cerune-buffer-v1 adapter. The trusted operator selects one work tree
 * per registration. The Cerune caller supplies no path or Git options. */
#include <git2.h>
#include <stdint.h>
#include <string.h>

#ifdef _WIN32
#define API __declspec(dllexport)
#else
#define API __attribute__((visibility("default")))
#endif

enum { OPEN_FAILED = 1, HEAD_FAILED, STATUS_FAILED, LIMIT, BAD_REQUEST, INIT_FAILED };

API int32_t repolarium_status(const char *directory, const uint8_t *input, uint64_t length,
                              uint8_t *output, uint64_t capacity,
                              uint64_t *processed, uint64_t *written) {
    git_repository *repo = NULL;
    git_reference *head = NULL;
    git_status_list *list = NULL;
    git_status_options opts;
    const char *branch = NULL;
    int32_t rc = OPEN_FAILED;
    (void)input;
    *processed = *written = 0;
    if (length || !*directory) return BAD_REQUEST;
#ifdef _WIN32
    if (!(directory[0] && directory[1] == ':' &&
          (directory[2] == '/' || directory[2] == '\\'))) return BAD_REQUEST;
#else
    if (directory[0] != '/') return BAD_REQUEST;
#endif
    if (git_libgit2_init() < 0) return INIT_FAILED;
    if (git_repository_open_ext(&repo, directory, GIT_REPOSITORY_OPEN_NO_SEARCH, NULL) < 0 ||
        git_repository_is_bare(repo)) goto done;
    rc = HEAD_FAILED;
    if (git_reference_lookup(&head, repo, "HEAD") < 0) goto done;
    if (git_reference_type(head) == GIT_REFERENCE_SYMBOLIC) {
        const char *target = git_reference_symbolic_target(head);
        if (!target || strncmp(target, "refs/heads/", 11)) goto done;
        branch = target + 11;
    } else {
        branch = "(detached)";
    }
    rc = STATUS_FAILED;
    if (git_status_options_init(&opts, GIT_STATUS_OPTIONS_VERSION) < 0) goto done;
    opts.show = GIT_STATUS_SHOW_INDEX_AND_WORKDIR;
    opts.flags = GIT_STATUS_OPT_INCLUDE_UNTRACKED | GIT_STATUS_OPT_EXCLUDE_SUBMODULES;
    if (git_status_list_new(&list, repo, &opts) < 0) goto done;
    size_t branch_len = strlen(branch);
    uint64_t count = git_status_list_entrycount(list);
    rc = LIMIT;
    if (capacity < 8 || branch_len > capacity - 8) goto done;
    for (int i = 0; i < 8; ++i) output[i] = (uint8_t)(count >> (8 * i));
    memcpy(output + 8, branch, branch_len);
    *written = 8 + branch_len;
    rc = 0;
done:
    git_status_list_free(list);
    git_reference_free(head);
    git_repository_free(repo);
    git_libgit2_shutdown();
    return rc;
}
