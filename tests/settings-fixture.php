<?php
// Minimal WordPress API doubles; validation and filesystem publishing run in PHP 8.5.
define( 'ABSPATH', '/' );
$GLOBALS['test_options'] = array();
$GLOBALS['test_hooks'] = array();
$GLOBALS['test_assets'] = array();
$GLOBALS['test_admin'] = true;
$GLOBALS['test_nonce'] = true;
class WP_Error {
    public function __construct( public $code, public $message ) {}
    public function get_error_message() { return $this->message; }
}
function is_wp_error( $value ) { return $value instanceof WP_Error; }
function add_action( $name, $callback ) { $GLOBALS['test_hooks'][ $name ][] = $callback; }
function add_filter( $name, $callback ) { add_action( $name, $callback ); }
function get_option( $name, $default = false ) { return $GLOBALS['test_options'][ $name ] ?? $default; }
function get_file_data( $file, $headers ) {
    preg_match( '/Version:\s*([0-9.]+)/', file_get_contents( $file ), $match );
    return array( 'version' => $match[1] );
}
function update_option( $name, $value, $autoload = null ) { $GLOBALS['test_options'][ $name ] = $value; return true; }
function wp_json_encode( $value, $flags = 0 ) { return json_encode( $value, $flags ); }
function plugin_dir_url( $file ) { return 'https://example.test/wp-content/plugins/transition-lab/'; }
function nocache_headers() {}
function sanitize_key( $value ) { return preg_replace( '/[^a-z0-9_-]/', '', strtolower( $value ) ); }
function wp_upload_dir( ...$args ) { return array( 'basedir' => '/uploads', 'baseurl' => 'https://example.test/uploads', 'error' => $GLOBALS['test_upload_error'] ?? false ); }
function trailingslashit( $value ) { return rtrim( $value, '/' ) . '/'; }
function wp_mkdir_p( $path ) { return is_dir( $path ) || mkdir( $path, 0777, true ); }
function current_user_can( $capability ) { return $GLOBALS['test_admin']; }
function wp_die( $message ) { throw new Exception( $message ); }
function check_admin_referer( $action ) { if ( ! $GLOBALS['test_nonce'] ) { throw new Exception( 'Invalid nonce' ); } }
function wp_unslash( $input ) { return $input; }
function get_current_user_id() { return 1; }
function set_transient( $name, $value, $seconds ) { $GLOBALS['test_options'][ $name ] = $value; }
function get_transient( $name ) { return $GLOBALS['test_options'][ $name ] ?? false; }
function delete_transient( $name ) { unset( $GLOBALS['test_options'][ $name ] ); }
function admin_url( $path ) { return 'https://example.test/wp-admin/' . $path; }
function wp_safe_redirect( $url ) { $GLOBALS['test_redirect'] = $url; }
function esc_attr( $value ) { return htmlspecialchars( (string) $value, ENT_QUOTES ); }
function esc_html( $value ) { return esc_attr( $value ); }
function esc_url( $value ) { return esc_attr( $value ); }
function checked( $value ) { if ( $value ) { echo 'checked'; } }
function selected( $value, $expected ) { if ( $value === $expected ) echo 'selected'; }
function home_url( $path ) { return 'https://example.test' . $path; }
function wp_nonce_field( $action ) { echo '<input type="hidden" name="_wpnonce" value="test">'; }
function submit_button( $text ) { echo '<button type="submit">' . esc_html( $text ) . '</button>'; }
function wp_enqueue_style( ...$args ) { $GLOBALS['test_assets']['styles'][] = $args; }
function wp_enqueue_script( ...$args ) { $GLOBALS['test_assets']['scripts'][] = $args; }
function wp_add_inline_style( ...$args ) { $GLOBALS['test_assets']['inline_styles'][] = $args; }
function wp_add_inline_script( ...$args ) { $GLOBALS['test_assets']['inline_scripts'][] = $args; }
require '/app/transition-lab.php';
