package ai.openapk.core.plugins;

/** Why an upload isn't an acceptable .bar file, in words its author can act on. */
public class InvalidBarException extends Exception {
    public InvalidBarException(String message) {
        super(message);
    }
}
