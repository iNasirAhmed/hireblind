package com.hireblind.processing.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

/**
 * The only place resume files are written to or read from. Every read is confined to the
 * configured storage directory, so a tampered or legacy path can never be used to read
 * arbitrary files from the server.
 */
@Component
public class ResumeStorage {

    private final Path root;

    public ResumeStorage(@Value("${processing.resume-storage-dir:/app/resumes}") String storageDir) {
        this.root = Path.of(storageDir).toAbsolutePath().normalize();
    }

    public Path root() {
        return root;
    }

    /** Writes a file named {@code <id><extension>} and returns its absolute path. */
    public Path store(String fileId, String extension, byte[] bytes) throws IOException {
        if (!fileId.matches("[A-Za-z0-9-]+") || !extension.matches("\\.[a-z0-9]{1,8}")) {
            throw new IllegalArgumentException("Unsafe resume file name");
        }
        Files.createDirectories(root);
        Path target = root.resolve(fileId + extension).normalize();
        Files.write(target, bytes);
        return target;
    }

    /** Removes a stored file, if it is one of ours. Returns whether a file was deleted. */
    public boolean delete(String storedPath) {
        return resolveStoredFile(storedPath).map(path -> {
            try {
                return Files.deleteIfExists(path);
            } catch (IOException e) {
                return false;
            }
        }).orElse(false);
    }

    /**
     * @return the stored file if {@code storedPath} points to an existing regular file inside
     *         the storage directory; empty otherwise
     */
    public Optional<Path> resolveStoredFile(String storedPath) {
        if (storedPath == null || storedPath.isBlank()) {
            return Optional.empty();
        }
        Path candidate;
        try {
            candidate = Path.of(storedPath).toAbsolutePath().normalize();
        } catch (RuntimeException e) {
            return Optional.empty();
        }
        if (!candidate.startsWith(root) || !Files.isRegularFile(candidate)) {
            return Optional.empty();
        }
        try {
            // Reject symlinks that escape the storage directory.
            Path real = candidate.toRealPath();
            return real.startsWith(root.toRealPath()) ? Optional.of(real) : Optional.empty();
        } catch (IOException e) {
            return Optional.empty();
        }
    }
}
