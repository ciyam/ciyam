// Copyright (c) 2026-2027 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

#ifdef PRECOMPILE_H
#  include "precompile.h"
#endif
#pragma hdrstop

#ifndef HAS_PRECOMPILED_STD_HEADERS
#  include <cstring>
#  include <csignal>
#  include <map>
#  include <set>
#  include <atomic>
#  include <chrono>
#  include <memory>
#  include <string>
#  include <fstream>
#  include <sstream>
#  include <stdexcept>
#endif

#include "http_handler.h"

#include "mime.h"
#include "regex.h"
#include "base64.h"
#include "config.h"
#include "format.h"
#include "sha256.h"
#include "threads.h"
#include "date_time.h"
#include "utilities.h"
#include "ciyam_base.h"
#include "class_base.h"
#include "ssl_socket.h"
#include "ciyam_session.h"
#include "ciyam_variables.h"
#include "ciyam_web_session.h"

#ifdef ZLIB_SUPPORT
#  include <zlib.h>
#endif

//#define DEBUG

//#define LOCAL_REQUESTS_ONLY

using namespace std;

string g_html_dir;

string g_none_tag;
string g_none_var;

string g_cws_admin_token;
string g_cws_admin_device;

string g_web_session_check;

string g_cws_username_for_prefix;

extern string g_temporary_directory;

extern atomic< size_t > g_active_listeners;

extern volatile sig_atomic_t g_server_shutdown;

namespace
{

const size_t c_max_line_length = 10000;

const size_t c_max_request_lines = 100;

const size_t c_large_file_buffer_size = 8194;

const size_t c_admin_access_check_cycles = 20;

const size_t c_admin_identity_expiry_seconds = 300;

// NOTE: How many names one "file-times" request may ask about, and how long each may be (more are left out).
const size_t c_file_times_name_max = 200;
const size_t c_file_times_names_max = 100;

#include "ciyam_constants.h"

constexpr const char* c_crlf = "\r\n";

constexpr const char* c_html = "html";

constexpr const char* c_ext_js = "js";
constexpr const char* c_ext_css = "css";
constexpr const char* c_ext_gif = "gif";
constexpr const char* c_ext_htm = "htm";
constexpr const char* c_ext_jpg = "jpg";
constexpr const char* c_ext_png = "png";
constexpr const char* c_ext_ttf = "ttf";
constexpr const char* c_ext_svg = "svg";
constexpr const char* c_ext_form = "form";
constexpr const char* c_ext_html = "html";
constexpr const char* c_ext_keys = "keys";
constexpr const char* c_ext_list = "list";
constexpr const char* c_ext_woff = "woff";
constexpr const char* c_ext_woff2 = "woff2";

constexpr const char* c_data_text = "text";
constexpr const char* c_data_image = "image";
constexpr const char* c_data_filename = "filename";
constexpr const char* c_data_application = "application";

constexpr const char* c_user_files_marker = "(0)";

constexpr const char* c_all_specials = " !\"#$%&'()*+,-./<=>?@[\\]^`{|}~";

constexpr const char* c_hdr_separator = ": ";

constexpr const char* c_data_separator = "\r\n\r\n";

constexpr const char* c_get_request = "GET";
constexpr const char* c_put_request = "PUT";
constexpr const char* c_head_request = "HEAD";
constexpr const char* c_post_request = "POST";
constexpr const char* c_patch_request = "PATCH";
constexpr const char* c_trace_request = "TRACE";
constexpr const char* c_delete_request = "DELETE";
constexpr const char* c_options_request = "OPTIONS";

constexpr const char* c_index_html = "index.html";

constexpr const char* c_links_file = ".links";
constexpr const char* c_redirects_file = ".redirects";

constexpr const char* c_ip_addr_file_ext = ".ip_addr";

constexpr const char* c_echo_endpoint = "/echo";
constexpr const char* c_system_endpoint = "/system";
constexpr const char* c_upload_endpoint = "/upload";
constexpr const char* c_uptime_endpoint = "/uptime";
constexpr const char* c_ip_addr_endpoint = "/ip-addr";
constexpr const char* c_unix_now_endpoint = "/unix-now";
constexpr const char* c_file_times_endpoint = "/file-times";
constexpr const char* c_post_limit_endpoint = "/post-limit";

constexpr const char* c_file_times_none_response = "[none]";

constexpr const char* c_cws_endpoint = "/cws";
constexpr const char* c_cws_endpoint_prefix = "/cws/";

constexpr const char* c_boundary_prefix = "boundary=";

constexpr const char* c_token_query_prefix = "&token=";

constexpr const char* c_access_query_prefix = "&access=";
constexpr const char* c_passwd_query_prefix = "&passwd=";

constexpr const char* c_request_query_prefix = "&request=";

constexpr const char* c_req_param_host = "Host:";

constexpr const char* c_http_1_1 = "HTTP/1.1";

constexpr const char* c_http_200_OK = "200 OK";

constexpr const char* c_http_301_Moved = "301 Moved Permanently";
constexpr const char* c_http_304_Not_Mod = "304 Not Modified";
constexpr const char* c_http_400_Bad_Req = "400 Bad Request";
constexpr const char* c_http_404_Not_Found = "404 Not Found";
constexpr const char* c_http_414_URI_Too_Long = "414 URI Too Long";
constexpr const char* c_http_500_Internal_Error = "500 Internal Server Error";

constexpr const char* c_http_date_prefix = "Date: ";
constexpr const char* c_http_server_prefix = "Server: ";
constexpr const char* c_http_location_prefix = "Location: ";
constexpr const char* c_http_modified_prefix = "Last-Modified: ";

constexpr const char* c_http_x_request_id_prefix = "X-Request-ID: ";

constexpr const char* c_http_cache_control_prefix = "Cache-Control: ";

constexpr const char* c_http_content_type_prefix = "Content-Type: ";
constexpr const char* c_http_content_length_prefix = "Content-Length: ";

constexpr const char* c_http_access_control_allow_origin_all = "Access-Control-Allow-Origin: *";

constexpr const char* c_http_host_header = "host";

constexpr const char* c_http_accept_encoding_header = "accept-encoding";

constexpr const char* c_http_content_type_header = "content-type";
constexpr const char* c_http_content_length_header = "content-length";
constexpr const char* c_http_content_disposition_header = "content-disposition";

constexpr const char* c_http_x_request_id_header = "x-request-id";
constexpr const char* c_http_x_forwarded_for_header = "x-forwarded-for";

constexpr const char* c_http_if_modified_since_header = "if-modified-since";

constexpr const char* c_http_connection_header_info = "Connection: keep-alive";

#ifdef LOCAL_REQUESTS_ONLY
constexpr const char* c_http_keep_alive_header_info = "Keep-Alive: timeout=1, max=100";
#else
constexpr const char* c_http_keep_alive_header_info = "Keep-Alive: timeout=10, max=100";
#endif

constexpr const char* c_http_no_sniff_header_info = "X-Content-Type-Options: nosniff";
constexpr const char* c_http_frame_self_header_info = "Content-Security-Policy: frame-ancestors 'self'";
constexpr const char* c_http_attachment_header_info = "Content-Disposition: attachment";

constexpr const char* c_http_gzip_header_info = "Content-Encoding: gzip";
constexpr const char* c_http_vary_header_info = "Vary: Accept-Encoding";

constexpr const char* c_http_encoding_gzip = "gzip";

constexpr const char* c_http_cache_control_no_cache = "no-cache";

constexpr const char* c_http_content_type_font_ttf = "font/ttf";
constexpr const char* c_http_content_type_font_woff = "font/woff";
constexpr const char* c_http_content_type_font_woff2 = "font/woff2";

constexpr const char* c_http_content_type_text_csv = "text/csv";
constexpr const char* c_http_content_type_text_plain = "text/plain";

constexpr const char* c_http_content_type_text_javascript = "text/javascript";

constexpr const char* c_http_content_type_text_css_utf8 = "text/css; charset=UTF-8";
constexpr const char* c_http_content_type_text_html_utf8 = "text/html; charset=UTF-8";
constexpr const char* c_http_content_type_text_plain_utf8 = "text/plain; charset=UTF-8";

constexpr const char* c_http_content_type_image_gif = "image/gif";
constexpr const char* c_http_content_type_image_jpg = "image/jpg";
constexpr const char* c_http_content_type_image_png = "image/png";
constexpr const char* c_http_content_type_image_svg = "image/svg";

constexpr const char* c_http_content_type_application_form = "application/x-www-form-urlencoded";
constexpr const char* c_http_content_type_application_json = "application/json";

constexpr const char* c_http_content_type_application_ciyam = "application/ciyam";

constexpr const char* c_http_content_type_multipart_form_data = "multipart/form-data";

constexpr const char* c_http_content_disposition_form_data = "form-data";

constexpr const char* c_html_test_response = "<!doctype html>\n<html>\n<head><title>Test HTML Page</title></head>\n<body><p>This is a HTML response for test purposes.</p></body>\n</html>\n";

constexpr const char* c_has_moved_html_response = "<!doctype html>\n<html>\n<head><title>Document Has Moved</title></head>\n<body><p>Document has moved <a href=\"DOCUMENT\">here</a>.</p></body>\n</html>\n";

constexpr const char* c_not_found_html_response = "<!doctype html>\n<html>\n<head><title>Document Not Found</title></head>\n<body><p>Unable to find document 'DOCUMENT'.</p></body>\n</html>\n";
constexpr const char* c_not_endpoint_html_response = "<!doctype html>\n<html>\n<head><title>Document Not Found</title></head>\n<body><p>Unable to find 'DOCUMENT' (incorrect endpoint?).</p></body>\n</html>\n";

constexpr const char* c_upload_tmp_filename = "upload.tmp";

constexpr const char* c_replace_document_marker = "DOCUMENT";

constexpr const char* c_query_param_name_names = "names";
constexpr const char* c_query_param_name_token = "token";
constexpr const char* c_query_param_name_format = "format";
constexpr const char* c_query_param_name_private = "private";
constexpr const char* c_query_param_name_verbose = "verbose";
constexpr const char* c_query_param_name_override = "override";
constexpr const char* c_query_param_name_prefixed = "prefixed";

constexpr const char* c_query_param_value_json = "json";
constexpr const char* c_query_param_value_text = "text";

const int c_num_retries = 5;

const int c_minimum_timeout = 30;

const int c_max_empty_chunks = 10;

const int c_min_post_data_rate = 4096;

const size_t c_max_waiting_handlers = 100;

const int c_accept_timeout = 250;

const int c_shutdown_timeout = 150;

#ifdef LOCAL_REQUESTS_ONLY
const int c_ssl_accept_timeout = 1000;

const int c_request_max_time = 2000;

const int c_post_data_free_time = 6000;
const int c_post_data_read_time = 1000;

const int c_initial_timeout = 500;
const int c_subsequent_timeout = 100;

const int c_response_timeout = 200;
#else
const int c_ssl_accept_timeout = 10000;

const int c_request_max_time = 20000;

const int c_post_data_free_time = 60000;
const int c_post_data_read_time = 10000;

const int c_initial_timeout = 5000;
const int c_subsequent_timeout = 1000;

const int c_response_timeout = 2000;
#endif

const size_t c_error_response_delay = 250;

inline string escaped_json( const string& s )
{
   return escaped( s, "/\"", '\\', c_json_escape_specials );
}

void restore_specials( string& str )
{
   string specials( c_all_specials );

   vector< string > hex_specials;

   for( size_t i = 0; i < specials.size( ); i++ )
   {
      string special;

      hex_encode( special, ( const unsigned char* )&specials[ i ], 1 );

      special = "%" + special;

      string::size_type pos = str.find( special );

      while( pos != string::npos )
      {
         str.erase( pos, special.size( ) );

         str.insert( pos, 1, specials[ i ] );

         pos = str.find( special );
      }
   }
}

string& url_decode( string& str )
{
   for( size_t i = 0; i < str.size( ); i++ )
   {
      if( str[ i ] == '%' )
      {
         // NOTE: As "i + 2 < size" - "size - 2" underflows for a string shorter than two (a lone "%" value).
         if( ( i + 2 ) < str.size( ) )
         {
            char ch = hex_nibble( str[ i + 1 ], true );

            ch <<= 4;

            ch |= hex_nibble( str[ i + 2 ], true );

            str.erase( i, 3 );
            str.insert( i, 1, ch );
         }
      }
   }

   return str;
}

// NOTE: Text made safe to put in an HTML page - the requested document's name, decoded, is put in the "not found" and
// "has moved" pages, where "%3Cscript%3E" would otherwise run as a script of the node's own (2026-11-28).
string escaped_html( const string& str )
{
   string s;

   for( size_t i = 0; i < str.size( ); i++ )
   {
      char c = str[ i ];

      if( c == '&' )
         s += "&amp;";
      else if( c == '<' )
         s += "&lt;";
      else if( c == '>' )
         s += "&gt;";
      else if( c == '"' )
         s += "&quot;";
      else if( c == '\'' )
         s += "&#39;";
      else
         s += c;
   }

   return s;
}

// NOTE: When a file below the web root last changed (as unix time) - for "file-times" (2026-11-29), and only for a file that
// would be served to anyone: a name with a control character, a hidden one (anything below ".user_files" among them), a user's
// keys, a session's own "ciyam_<access>" script or list, or anything that isn't a file below the web root, is not found.
bool web_file_time( const string& name, int64_t& modified )
{
   if( name.empty( ) || ( name.size( ) > c_file_times_name_max ) )
      return false;

   string document( name );

   if( document[ 0 ] != '/' )
      document = '/' + document;

   for( size_t i = 0; i < document.size( ); i++ )
   {
      unsigned char ch = ( unsigned char )document[ i ];

      if( ( ch < 0x20 ) || ( ch == 0x7f ) )
         return false;
   }

   if( document.find( "/." ) != string::npos )
      return false;

   string file_name( document.substr( document.rfind( '/' ) + 1 ) );

   string::size_type pos = file_name.rfind( '.' );

   if( ( pos != string::npos ) && ( lower( file_name.substr( pos + 1 ) ) == c_ext_keys ) )
      return false;

   if( file_name.find( c_ciyam_prefix ) == 0 )
   {
      string rest( file_name.substr( strlen( c_ciyam_prefix ) ) );

      if( rest.substr( 0, rest.find( '.' ) ).find_first_not_of( "0123456789" ) == string::npos )
         return false;
   }

   bool rc = true;

   string check_path( absolute_path( g_html_dir + document, &rc ) );

   string start_dir( file_target( g_html_dir ) );

   if( start_dir.empty( ) || ( start_dir[ start_dir.length( ) - 1 ] != '/' ) )
      start_dir += '/';

   if( !rc || ( check_path.find( start_dir ) != 0 ) || !file_exists( check_path ) || dir_exists( check_path ) )
      return false;

   modified = last_modification_time( check_path );

   return true;
}

string format_date_time( const date_time& dtm )
{
   string formatted_date_time( dtm.weekday_name( true ) );

   formatted_date_time += ", ";

   day d = dtm.get_day( );

   if( d < 10 )
      formatted_date_time += '0';

   formatted_date_time += to_string( ( int )d ) + ' ';

   formatted_date_time += dtm.month_name( true ) + ' ';

   formatted_date_time += to_string( dtm.get_year( ) ) + ' ';

   formatted_date_time += dtm.get_time( ).as_string( e_time_format_hhmmss, true );

   formatted_date_time += " GMT";

   return formatted_date_time;
}

bool parse_query_params( const string& qry_info, map< string, string >& params )
{
   bool retval = true;

   if( !qry_info.empty( ) )
   {
      vector< string > pairs;

      split( qry_info, pairs, '&' );

      for( size_t i = 0; i < pairs.size( ); i++ )
      {
         string next_pair( pairs[ i ] );

         string::size_type pos = next_pair.find( '=' );

         if( pos == string::npos )
         {
            retval = false;

            break;
         }

         string name( next_pair.substr( 0, pos ) );
         string value( next_pair.substr( pos + 1 ) );

         if( params.count( name ) )
         {
            retval = false;

            break;
         }

         params[ name ] = url_decode( value );
      }
   }

   return retval;
}

constexpr const char* c_cws_force_admin_update = "cws_force_admin_update";

mutex g_mutex;

string g_server_id;

string g_version_string;

string g_cws_endpoint_prefix;

atomic< size_t > g_active_handlers;
atomic< size_t > g_waiting_handlers;

atomic< time_t > g_links_file_mod;
atomic< time_t > g_redirects_file_mod;

atomic< size_t > g_num_request_handler;

vector< string > g_links;

map< string, string > g_redirects;

#ifdef ZLIB_SUPPORT
// NOTE: The node's own text files as last sent compressed - each with when it last changed and its size, so it is compressed
// again only once it has changed.
map< string, pair< string, string > > g_gzipped_files;
#endif

size_t g_max_post_data_allowed = 0;

inline void increment_handlers( )
{
   ++g_active_handlers;
}

inline void deccrement_handlers( )
{
   --g_active_handlers;
}

bool file_has_changed( const char* p_file_name, atomic< time_t >& file_mod )
{
   bool changed = false;

   time_t t = 0;

   if( p_file_name && file_exists( p_file_name ) )
      t = last_modification_time( p_file_name );

   if( t != file_mod )
      changed = true;

   file_mod = t;

   return changed;
}

#ifdef ZLIB_SUPPORT
string gzipped( const string& data )
{
   z_stream stream;

   memset( &stream, 0, sizeof( stream ) );

   // NOTE: A window of 15 bits, and 16 more for a gzip header and trailer (rather than zlib's own).
   if( deflateInit2( &stream, Z_BEST_COMPRESSION, Z_DEFLATED, 15 + 16, 8, Z_DEFAULT_STRATEGY ) != Z_OK )
      throw runtime_error( "unable to initialise gzip compression" );

   string output( deflateBound( &stream, data.size( ) ), '\0' );

   stream.next_in = ( Bytef* )data.data( );
   stream.avail_in = data.size( );

   stream.next_out = ( Bytef* )&output[ 0 ];
   stream.avail_out = output.size( );

   int rc = deflate( &stream, Z_FINISH );

   output.resize( stream.total_out );

   deflateEnd( &stream );

   if( rc != Z_STREAM_END )
      throw runtime_error( "unable to gzip compress data" );

   return output;
}

string gzipped_file( const string& file_name )
{
   string stamp( to_string( last_modification_time( file_name ) ) + ':' + to_string( file_size( file_name ) ) );

   {
      guard g( g_mutex );

      if( g_gzipped_files.count( file_name ) && ( g_gzipped_files[ file_name ].first == stamp ) )
         return g_gzipped_files[ file_name ].second;
   }

   // NOTE: Compressed outside the lock - another request for the same file meanwhile only compresses it too.
   string data( gzipped( buffer_file( file_name ) ) );

   guard g( g_mutex );

   g_gzipped_files[ file_name ] = make_pair( stamp, data );

   return data;
}
#endif

void redact_query_value( string& str, const char* p_query_prefix, size_t prefix_length )
{
   string::size_type pos = str.find( p_query_prefix );

   if( pos != string::npos )
   {
      pos += prefix_length;

      string::size_type rpos = str.find_first_of( "& ", pos );

      if( rpos == string::npos )
      {
         size_t len = ( str.length( ) - prefix_length - pos );

         str.erase( pos );

         str += string( len, 'X' );
      }
      else
      {
         str.erase( pos, rpos - pos );

         str.insert( pos, string( rpos - pos, 'X' ) );
      }
   }
}

void parse_header_info( const vector< string >& header_lines, map< string, string >& header_info )
{
   for( size_t i = 0; i < header_lines.size( ); i++ )
   {
      string next( header_lines[ i ] );

      string::size_type pos = next.find( c_hdr_separator );

      string name( lower( next.substr( 0, pos ) ) );

      string data;

      if( pos != string::npos )
         data = next.substr( pos + 2 );

      TRACE_LOG( TRACE_VERBOSE | TRACE_SESSION, name + c_hdr_separator + data );

      header_info[ name ] = data;
#ifdef DEBUG
      if( i == 0 )
         cerr << "\n[Header Info]" << endl;

      cerr << header_lines[ i ] << endl;
#endif
   }
}

void parse_query_info(
 const string& http_qry_info, map< string, string >& params,
 string& user, string& uuid, string& access, string& device, string& session,
 string& error, bool& is_json_output, bool& is_text_output, bool& is_verbose, bool& has_format_parameter )
{
   if( !http_qry_info.empty( ) )
   {
      if( !parse_query_params( http_qry_info, params ) )
         // FUTURE: This message should be handled as a server string message.
         error = "Invalid format for query parameters '" + http_qry_info + "'.";
      else
      {
         if( params.count( c_query_param_name_format ) )
         {
            if( params[ c_query_param_name_format ] == c_query_param_value_json )
               is_json_output = true;
            else if( params[ c_query_param_name_format ] == c_query_param_value_text )
               is_text_output = true;
            else
               // FUTURE: This message should be handled as a server string message.
               error = "Invalid format value '" + params[ c_query_param_name_format ] + "'.";

            if( error.empty( ) )
               has_format_parameter = true;
         }

         if( params.count( c_query_param_name_user ) )
            user = params[ c_query_param_name_user ];

         if( params.count( c_query_param_name_uuid ) )
            uuid = params[ c_query_param_name_uuid ];

         if( params.count( c_query_param_name_access ) )
            access = params[ c_query_param_name_access ];

         if( params.count( c_query_param_name_device ) )
            device = params[ c_query_param_name_device ];

         if( params.count( c_query_param_name_session ) )
            session = params[ c_query_param_name_session ];

         if( params.count( c_query_param_name_verbose ) )
            is_verbose = true;
      }
   }
}

void parse_http_request( const string& request, string& http_verb,
 string& http_document, string& http_protocol, string& http_qry_info, http_request_type& request_type )
{
   string http_request( request );

   string::size_type pos = http_request.find( ' ' );

   http_verb = http_request.substr( 0, pos );

   if( http_verb == c_get_request )
      request_type = e_http_request_type_get;
   else if( http_verb == c_put_request )
      request_type = e_http_request_type_put;
   else if( http_verb == c_head_request )
      request_type = e_http_request_type_head;
   else if( http_verb == c_post_request )
      request_type = e_http_request_type_post;
   else if( http_verb == c_patch_request )
      request_type = e_http_request_type_patch;
   else if( http_verb == c_trace_request )
      request_type = e_http_request_type_trace;
   else if( http_verb == c_delete_request )
      request_type = e_http_request_type_delete;
   else if( http_verb == c_options_request )
      request_type = e_http_request_type_options;

   if( pos != string::npos )
   {
      http_document = http_request.substr( pos + 1 );

      http_request.erase( pos );

      pos = http_document.find( ' ' );

      if( pos != string::npos )
      {
         http_protocol = http_document.substr( pos + 1 );

         http_document.erase( pos );
      }

      pos = http_document.find( '?' );

      if( pos != string::npos )
      {
         http_qry_info = http_document.substr( pos + 1 );

         http_document.erase( pos );
      }
   }
}

}

class http_request_handler : public thread
{
   public:
#ifdef SSL_SUPPORT
   http_request_handler( ssl_socket* p_socket, const string& ip_addr );
#else
   http_request_handler( tcp_socket* p_socket, const string& ip_addr );
#endif

   ~http_request_handler( );

   void on_start( );

   private:
   bool init_connection( );

   void process_requests( );

   void finished_waiting( );

   bool is_waiting;
   bool using_tls;

   string ip_addr;

#ifdef SSL_SUPPORT
   std::unique_ptr< ssl_socket > up_socket;
#else
   std::unique_ptr< tcp_socket > up_socket;
#endif
};

#ifdef SSL_SUPPORT
http_request_handler::http_request_handler( ssl_socket* p_socket, const string& ip_addr )
#else
http_request_handler::http_request_handler( tcp_socket* p_socket, const string& ip_addr )
#endif
 :
 is_waiting( true ),
 using_tls( false ),
 ip_addr( ip_addr )
{
   up_socket.reset( p_socket );

   if( !( *up_socket ) )
      throw runtime_error( "unexpected invalid socket in http_request_handler::http_request_handler" );

   up_socket->set_no_delay( );

   increment_handlers( );

   ++g_waiting_handlers;
}

http_request_handler::~http_request_handler( )
{
   finished_waiting( );

   deccrement_handlers( );
}

void http_request_handler::finished_waiting( )
{
   if( is_waiting )
   {
      is_waiting = false;

      --g_waiting_handlers;
   }
}

// NOTE: Is called from "on_start" rather than the
// constructor so that a very slow (or completely
// silent) connection will only hold up itself as
// the constructor is executed by the thread that
// is accepting new connections.
bool http_request_handler::init_connection( )
{
   bool okay = false;

   try
   {
#ifdef SSL_SUPPORT
      if( this->up_socket->is_tls_handshake( ) )
      {
         this->up_socket->ssl_accept( c_ssl_accept_timeout );

         using_tls = true;
      }
#endif

      if( !g_server_shutdown )
         okay = true;
   }
   catch( exception& x )
   {
      TRACE_LOG( TRACE_INITIAL | TRACE_SESSION, string( "(http_request_handler) init_connection: " ) + x.what( ) );
   }
   catch( ... )
   {
      TRACE_LOG( TRACE_INITIAL | TRACE_SESSION, string( "(http_request_handler) init_connection: unexpected exception occurred" ) );
   }

   if( !okay )
      up_socket->close( );

   return okay;
}

void http_request_handler::process_requests( )
{
   bool first = true;
   bool had_request = false;

   string protocol_prefix( !using_tls ? "http" : "https" );

   protocol_prefix += "://";

   string handler_error;

   size_t handler = ++g_num_request_handler;

#ifdef DEBUG
   cerr << "\n*** started request/response ***" << endl;
#endif
   try
   {
      while( true )
      {
#ifdef DEBUG
         cerr << "\n" << date_time::local( ).as_string( e_time_format_hhmmssth, true ) << '\n' << endl;
#endif
         string next_line, http_request;

         next_line.reserve( c_max_line_length );
         http_request.reserve( c_max_line_length );

         vector< string > header_lines;

         map< string, string > header_info;

         bool had_empty = false;

         int retries = c_num_retries;

         // NOTE: The timeout for reading a line is for each character
         // so in order to prevent a connection from being able to keep
         // its place by sending very slowly the total time is limited
         // (for the request line and all of its headers).
         up_socket->set_input_limit( c_request_max_time );

         while( true )
         {
            if( up_socket->read_line( next_line,
             ( first ? c_initial_timeout : c_subsequent_timeout ), c_max_line_length ) <= 0 )
            {
               if( up_socket->had_blank_line( ) )
               {
                  had_empty = true;

                  break;
               }

               if( !( *up_socket ) || had_request || !retries-- )
                  break;
               else
                  continue;
            }

            first = false;

            if( http_request.empty( ) )
            {
               http_request = next_line;

               clear_key( next_line, true );
            }
            else
            {
               header_lines.push_back( next_line );

               next_line.erase( );
            }

            if( header_lines.size( ) >= c_max_request_lines )
            {
               ostringstream osstr;

               osstr << c_http_1_1 << ' ' << c_http_414_URI_Too_Long << c_crlf << c_crlf;

               string response( osstr.str( ) );

               up_socket->send_n( ( unsigned char* )response.data( ), response.length( ), c_response_timeout );

               throw runtime_error( "max. allowed request lines was exceeded" );
            }
         }

         if( !had_empty || http_request.empty( ) )
         {
#ifdef DEBUG
            cerr << "(empty or incomplete request)" << endl;
#endif
            break;
         }

         had_request = true;

         finished_waiting( );

         up_socket->clear_input_limit( );

         IF_IS_TRACING( TRACE_DETAILS | TRACE_SESSION )
         {
            string request_to_log( http_request );

            string::size_type pos = request_to_log.find( '?' );

            if( pos != string::npos )
            {
               // NOTE: For easier redaction
               // changes the "query string"
               // separator to the parameter
               // separator (and restores it
               // back after redaction).
               request_to_log[ pos ] = '&';

               redact_query_value( request_to_log, c_token_query_prefix, CONST_LENGTH( c_token_query_prefix ) );

               redact_query_value( request_to_log, c_access_query_prefix, CONST_LENGTH( c_access_query_prefix ) );
               redact_query_value( request_to_log, c_passwd_query_prefix, CONST_LENGTH( c_passwd_query_prefix ) );

               redact_query_value( request_to_log, c_request_query_prefix, CONST_LENGTH( c_request_query_prefix ) );

               request_to_log[ pos ] = '?';
            }

            TRACE_LOG( TRACE_DETAILS | TRACE_SESSION,
             to_comparable_string( handler, false, 8 ) + " - " + request_to_log );
         }

#ifdef DEBUG
         cerr << "handler #" << handler << "\n[Request]\n" << http_request << endl;
#endif
         parse_header_info( header_lines, header_info );

         string http_verb, http_document, http_protocol, http_qry_info;

         http_request_type request_type = e_http_request_type_unknown;

         parse_http_request( http_request,
          http_verb, http_document, http_protocol, http_qry_info, request_type );

#ifdef DEBUG
         cerr << "\nrequest ==> " << http_request << endl;
         cerr << "document ==> " << http_document << endl;
         cerr << "protocol ==> " << http_protocol << endl;

         if( !http_qry_info.empty( ) )
            cerr << "qry_info ==> " << http_qry_info << endl;
#endif

         bool found = false;

         bool is_verbose = false;

         bool was_endpoint = false;
         bool has_unread_data = false;

         bool is_json_output = false;
         bool is_text_output = true;

         bool has_valid_session = false;
         bool has_format_parameter = false;

         ostringstream osstr;

         string data, user, uuid, error, header, access, device,
          response, session, request_id, moved_document, large_file_name;

         // NOTE: If document ends in '/' then will
         // automatically append "index.html".
         if( !http_document.empty( ) )
         {
            string::size_type pos = http_document.rfind( '/' );

            if( ( pos != string::npos )
             && ( pos == ( http_document.length( ) - 1 ) ) )
               http_document += c_index_html;
         }

         if( http_document.find( ".." ) != string::npos )
            throw runtime_error( "unepected non-absolute path '" + http_document + "'" );

         map< string, string > params;

         parse_query_info( http_qry_info,
          params, user, uuid, access, device, session, error,
          is_json_output, is_text_output, is_verbose, has_format_parameter );

         if( error.empty( )
          && header_info.count( c_http_content_length_header ) )
         {
            size_t data_length = from_string< size_t >( header_info[ c_http_content_length_header ] );

            if( !g_max_post_data_allowed || ( data_length <= g_max_post_data_allowed ) )
            {
               data = string( data_length, '\0' );

               chrono::steady_clock::time_point started = chrono::steady_clock::now( );

               // NOTE: The timeout for reading data is for each piece of it
               // so the time for each read is limited in order to check how
               // quickly the data is being sent (is long enough for a whole
               // TLS record to arrive when using a very slow connection).
               up_socket->set_input_limit( c_post_data_read_time );

               int received = up_socket->recv_n( ( unsigned char* )data.data( ), data_length, c_subsequent_timeout );

               if( received < 0 )
               {
                  data.erase( );

                  has_unread_data = true;

                  error = "unexpected error occurred reading post data";
               }
               else
               {
                  if( received < data_length )
                  {
                     size_t remaining = ( data_length - received );

                     bool had_error = false;
                     bool was_too_slow = false;

                     size_t empty_chunks = 0;

                     while( remaining )
                     {
#ifdef DEBUG
                        cerr << "received = " << received << endl;
                        cerr << "remaining = " << remaining << endl;
#endif
                        up_socket->set_input_limit( c_post_data_read_time );

                        int next_chunk = up_socket->recv_n(
                         ( unsigned char* )data.data( ) + received, remaining, c_subsequent_timeout );
#ifdef DEBUG
                        cerr << "next_chunk = " << next_chunk << '\n' << endl;
#endif
                        if( next_chunk < 0 )
                           had_error = true;
                        else if( next_chunk == 0 )
                        {
                           if( ++empty_chunks > c_max_empty_chunks )
                              had_error = true;
                        }
                        else
                        {
                           received += next_chunk;
                           remaining -= next_chunk;

                           empty_chunks = 0;
                        }

                        // NOTE: After the "free time" must have been sent at
                        // no less than the minimum rate (on average from the
                        // start) so that sending very slowly can't be used to
                        // keep a connection open.
                        if( remaining && !had_error )
                        {
                           int64_t elapsed = chrono::duration_cast< chrono::milliseconds >(
                            chrono::steady_clock::now( ) - started ).count( );

                           if( ( elapsed > c_post_data_free_time )
                            && ( received < ( ( elapsed / 1000 ) * c_min_post_data_rate ) ) )
                              had_error = was_too_slow = true;
                        }

                        if( had_error )
                        {
                           data.erase( );

                           has_unread_data = true;

                           if( was_too_slow )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Post data was sent too slowly.";
                           else
                              error = "unexpected error occurred reading post data";

                           break;
                        }
                     }
                  }
               }

               up_socket->clear_input_limit( );
            }
            else
            {
               has_unread_data = true;

               // FUTURE: This message should be handled as a server string message.
               error = "Post data was too large (maximum allowed is " + format_bytes( g_max_post_data_allowed ) + ").";
            }
         }
         else if( header_info.count( c_http_content_length_header )
          && ( from_string< size_t >( header_info[ c_http_content_length_header ] ) > 0 ) )
            has_unread_data = true;

         // NOTE: If POST content is "application/ciyam" then it is processed
         // now as a replacement HTTP request (but it will retain all headers
         // and query parameters unless replacement values are now provided).
         if( !data.empty( ) && header_info.count( c_http_content_type_header )
          && ( header_info[ c_http_content_type_header ] == c_http_content_type_application_ciyam ) )
         {
            string::size_type pos = data.find( '\n' );

            if( pos == string::npos )
               throw runtime_error( "invalid CIYAM application content data (missing format line)" );

            string format( data.substr( 0, pos ) );

            data.erase( 0, pos + 1 );

            if( format == "plain" )
            {
               http_verb.erase( );
               http_document.erase( );
               http_protocol.erase( );
               http_qry_info.erase( );

               parse_http_request( data,
                http_verb, http_document, http_protocol, http_qry_info, request_type );

               if( !http_qry_info.empty( ) )
                  parse_query_info( http_qry_info,
                   params, user, uuid, access, device, session, error,
                   is_json_output, is_text_output, is_verbose, has_format_parameter );

               pos = data.find( "\n\n" );

               if( pos == string::npos )
                  data.erase( );
               else
               {
                  if( pos != 0 )
                  {
                     string headers( data.substr( 0, pos ) );

                     vector< string > header_lines;

                     split( headers, header_lines, '\n' );

                     parse_header_info( header_lines, header_info );
                  }

                  data.erase( 0, pos + 2 );
               }
            }

#ifdef DEBUG
            cerr << "\nCIYAM (replaced)" << endl;
            cerr << "request ==> " << http_request << endl;
            cerr << "document ==> " << http_document << endl;
            cerr << "protocol ==> " << http_protocol << endl;

            if( !http_qry_info.empty( ) )
               cerr << "qry_info ==> " << http_qry_info << endl;
#endif
         }

         if( header_info.count( c_http_x_request_id_header ) )
            request_id = header_info[ c_http_x_request_id_header ];

         bool unchanged = false;

         bool has_content_type = false;

         date_time now( date_time::standard( ) );

         string formatted_dtm( format_date_time( now ) );

         // NOTE: If both a "user" and "uuid" parameter have been
         // provided then verifies that one session has a "@uuid"
         // session variable matching the "uuid" value along with
         // an "@irc_user" session variable for this same session
         // that matches the "user" value. If both conditions are
         // met then handle the request as though it was provided
         // by a valid "web session".
         if( error.empty( ) && !user.empty( ) && !uuid.empty( ) )
         {
            vector< string > identities;

            if( num_have_session_variable(
             get_special_var_name( e_special_var_uuid ), uuid, &identities ) == 1 )
            {
               string irc_user( get_session_variable(
                get_special_var_name( e_special_var_irc_user ), from_string< size_t >( identities[ 0 ] ) ) );

               if( user == irc_user )
                  has_valid_session = true;
            }
         }

         // NOTE: Forgets the "user" and "uuid" values if were not valid.
         if( !has_valid_session && ( !uuid.empty( ) || !user.empty( ) ) )
         {
            user.erase( );
            uuid.erase( );
         }

         // NOTE: If "web session" access credentials have been provided
         // then is checking that a matching web session system variable
         // exists in order to determine that it is a valid session.
         if( error.empty( )
          && !access.empty( ) && !device.empty( ) && !session.empty( )
          && ( ( access == g_cws_admin_token ) || has_user_info( access ) ) )
         {
            string var_prefix( get_special_var_name( e_special_var_web ) + '.' );

            string user_name( ( access == g_cws_admin_token ) ? string( c_admin ) : get_user_name( access ) );

            string check_session( get_system_variable( var_prefix
             + user_name + '.' + device + '.' + string( c_query_param_name_session ) ) );

            if( session == check_session )
               has_valid_session = true;
         }

         if( !data.empty( ) )
         {
            if( http_document == c_echo_endpoint )
            {
               found = true;

               was_endpoint = true;

               if( !header_info.count( c_http_content_type_header ) )
                  header_info[ c_http_content_type_header ] = c_http_content_type_text_plain_utf8;

               has_content_type = true;

               osstr << c_http_1_1 << ' ' << c_http_200_OK << c_crlf
                << c_http_server_prefix << g_server_id << c_crlf << c_http_date_prefix << formatted_dtm << c_crlf;

               if( !request_id.empty( ) )
                  osstr << c_http_x_request_id_prefix << request_id << c_crlf;

               osstr << c_http_content_type_prefix << header_info[ c_http_content_type_header ] << c_crlf;

               if( !is_json_output )
                  response = data;
               else
               {
                  if( header_info[ c_http_content_type_header ] == c_http_content_type_application_json )
                     response = "{\"data\":" + data + "}";
                  else
                     response = "{\"data\":\"" + escaped_json( data ) + "\"}";
               }
            }
            else if( http_document == c_upload_endpoint )
            {
               found = true;

               was_endpoint = true;

               string boundary, filename, local_filename;

               has_content_type = true;

               osstr << c_http_1_1 << ' ' << c_http_200_OK << c_crlf
                << c_http_server_prefix << g_server_id << c_crlf << c_http_date_prefix << formatted_dtm << c_crlf;

               size_t uploaded_size = data.length( );

               if( header_info.count( c_http_content_type_header ) )
               {
                  vector< string > parts;

                  split( header_info[ c_http_content_type_header ], parts, "; " );

                  if( parts.size( ) && ( parts[ 0 ] == c_http_content_type_multipart_form_data ) )
                  {
                     if( parts.size( ) > 1 )
                     {
                        string info( parts[ 1 ] );

                        if( info.find( c_boundary_prefix ) == 0 )
                           boundary = info.substr( CONST_LENGTH( c_boundary_prefix ) );
                     }
                  }
               }

               if( !request_id.empty( ) )
                  osstr << c_http_x_request_id_prefix << request_id << c_crlf;

               osstr << c_http_content_type_prefix << c_http_content_type_text_plain_utf8 << c_crlf;

               if( !boundary.empty( ) )
               {
                  mime_decoder decoder( c_http_content_type_prefix + header_info[ c_http_content_type_header ] );

                  string type( decoder.get_type( ) );
                  string subtype( decoder.get_subtype( ) );
                  string boundary( decoder.get_boundary( ) );
#ifdef DEBUG
                  cerr << "\n(decoder) type = " << type << endl;
                  cerr << "(decoder) subtype = " << subtype << endl;
#endif
                  string extra;

                  if( type == "multipart" )
                     extra = "\r\n";

                  string::size_type pos = data.find( boundary + extra );

                  if( pos == 0 )
                  {
                     data.erase( 0, boundary.size( ) + extra.size( ) );

                     string final_boundary( extra );

                     final_boundary += boundary + "--" + extra;

                     pos = data.rfind( final_boundary );

                     if( pos != string::npos )
                        data.erase( pos );

                     pos = data.find( c_data_separator );

                     // NOTE: For multipart the data will
                     // contain header lines separated by
                     // CRLFs. The header lines are taken
                     // from the data with CRLFs replaced
                     // with just LFs and then decoded.
                     if( pos != string::npos )
                     {
                        string prefix( data.substr( 0, pos + CONST_LENGTH( c_data_separator ) ) );

                        data.erase( 0, pos + CONST_LENGTH( c_data_separator ) );

                        replace( prefix, "\r\n", "\n" );

                        mime_decoder data_decoder( prefix );

#ifdef DEBUG
                        cerr << "\ndata_decoder.get_type( ) = " << data_decoder.get_type( ) << endl;
                        cerr << "data_decoder.get_subtype( ) = " << data_decoder.get_subtype( ) << endl;
#endif
                        string form_data( data_decoder.get_form_data( ) );

                        if( !form_data.empty( ) )
                        {
                           vector< string > lines;

                           split( form_data, lines, '\n' );

                           for( size_t i = 0; i < lines.size( ); i++ )
                           {
                              string next_line( lines[ i ] );

                              string::size_type pos = next_line.find( '=' );

                              string name( next_line.substr( 0, pos ) );

                              string value;

                              if( pos != string::npos )
                                 value = next_line.substr( pos + 1 );

                              if( name == c_data_filename )
                              {
                                 filename = value;

                                 restore_specials( filename );
#ifdef DEBUG
                                 cerr << "\n==> filename uploaded \"" << filename << "\"" << endl;
#endif
                              }
                           }
                        }

#ifdef DEBUG
                        local_filename = "x";
#else
                        local_filename = g_temporary_directory + '/';

                        if( has_valid_session )
                        {
                           string user_name( user );

                           if( user_name.empty( ) )
                              user_name = ( access == g_cws_admin_token )
                               ? string( c_admin ) : get_user_name( access );

                           string web_user_files( g_html_dir + '/' + string( c_user_files_dir ) );

                           if( !dir_exists( web_user_files ) )
                              create_dir( web_user_files );

                           if( !dir_exists( web_user_files ) )
                              throw runtime_error( "unable to create '" + web_user_files + "'" );

                           web_user_files += '/' + user_name;

                           if( !dir_exists( web_user_files ) )
                              create_dir( web_user_files );

                           if( !dir_exists( web_user_files ) )
                              throw runtime_error( "unable to create '" + web_user_files + "'" );

                           // NOTE: A "private" upload is kept where only its owner can read it back (2026-11-29).
                           if( params.count( c_query_param_name_private ) )
                           {
                              web_user_files += '/' + string( c_user_files_private_dir );

                              if( !dir_exists( web_user_files ) )
                                 create_dir( web_user_files );

                              if( !dir_exists( web_user_files ) )
                                 throw runtime_error( "unable to create '" + web_user_files + "'" );
                           }

                           local_filename = web_user_files;

                           // NOTE: Need to use this
                           // to allow for UTF-8.
                           bool has_utf_chars = false;

                           local_filename += '/';

                           // NOTE: An "override" name is used in place of the file's own (and replaces any file of that name)
                           // so a user can have one file at a known name - their profile picture, say (2026-11-28).
                           string name( ( params.count( c_query_param_name_override ) && !params[ c_query_param_name_override ].empty( ) )
                            ? params[ c_query_param_name_override ] : filename );

                           name = valid_file_name( name, &has_utf_chars );

                           // NOTE: Never a hidden file - one could be written but never read back or listed.
                           while( !name.empty( ) && ( name[ 0 ] == '.' ) )
                              name.erase( 0, 1 );

                           if( name.empty( ) )
                              name = c_upload_tmp_filename;

                           // NOTE: A "prefixed" name starts with a "unix_unique" value (the Unix time and three digits more) so two
                           // uploads of the same name in the same second are two files - and is never one already there, should the
                           // clock have gone back since an earlier one (2026-11-30).
                           if( params.count( c_query_param_name_prefixed ) )
                           {
                              string prefixed( to_string( unix_unique( ) ) + ' ' + name );

                              while( file_exists( local_filename + prefixed ) )
                                 prefixed = to_string( unix_unique( ) ) + ' ' + name;

                              name = prefixed;
                           }

                           local_filename += name;
                        }

                        // NOTE: If not a "web session" upload
                        // then uses the name "upload.tmp" (so
                        // that testing will not inadvertantly
                        // fill up the temporary file system).
                        if( !has_valid_session )
                           local_filename += c_upload_tmp_filename;
#endif

                        ofstream outf( local_filename );

                        // NOTE: Is only storing an SHA256
                        // digest when not a valid session
                        // to provide very simple testing.
                        if( !has_valid_session )
                        {
                           sha256 hash( data );

                           data = hash.get_digest_as_string( );
                        }

                        outf << data;
                     }
                  }
               }

               if( !is_verbose )
                  response = local_filename;
               else
                  response = "Uploaded as \"" + local_filename + "\" (" + format_bytes( uploaded_size ) + ").";
            }
         }
         else if( error.empty( ) )
         {
            if( ( http_document == c_cws_endpoint )
             || ( http_document.find( g_cws_endpoint_prefix ) == 0 ) )
            {
               was_endpoint = true;

               string prefix( c_web_access_prefix );

               cws_paramaters cws_params;

               cws_params.ip_addr = ip_addr;

               cws_params.is_json_output = is_json_output;

               if( params.count( c_query_param_name_access ) )
                  cws_params.access = params[ c_query_param_name_access ];

               if( params.count( c_query_param_name_device ) )
                  cws_params.device = params[ c_query_param_name_device ];

               if( params.count( c_query_param_name_passwd ) )
                  cws_params.passwd = params[ c_query_param_name_passwd ];

               if( params.count( c_query_param_name_options ) )
                  cws_params.options = params[ c_query_param_name_options ];

               if( params.count( c_query_param_name_payload ) )
                  cws_params.payload = params[ c_query_param_name_payload ];

               if( params.count( c_query_param_name_request ) )
                  cws_params.request = params[ c_query_param_name_request ];

               if( params.count( c_query_param_name_session ) )
                  cws_params.session = params[ c_query_param_name_session ];

               string endpoint_suffix;

               if( http_document.find( g_cws_endpoint_prefix ) == 0 )
                  endpoint_suffix = http_document.substr( g_cws_endpoint_prefix.length( ) );

               if( !cws_params.passwd.empty( ) )
               {
                  if( base64::valid_characters( cws_params.passwd, true ) )
                  {
                     bool bad_credentials = false;

                     cws_params.passwd = base64::decode( cws_params.passwd, true );

                     string::size_type pos = cws_params.passwd.find( ':' );

                     // NOTE: Only report a username being "taken" if
                     // has a user info record with no password hash.
                     if( pos != string::npos )
                     {
                        string name( cws_params.passwd.substr( 0, pos ) );

                        if( name == c_admin )
                        {
                           if( cws_params.access != g_cws_admin_token )
                              bad_credentials = true;
                        }
                        else
                        {
                           // NOTE: A nominated (or reset) user can only be claimed with its nominated username
                           // (unless it had been prefixed with a '?' to indicate that it is only a suggestion).
                           string nominated( get_system_variable( g_cws_username_for_prefix + cws_params.access ) );

                           if( !nominated.empty( ) && ( nominated[ 0 ] == '?' ) )
                              nominated.erase( );

                           // NOTE: Credentials with a keys guard check ("<user>:<password>:<rounds>:<check>") are for
                           // a password reset with words which only needs the account to exist (as everything else is
                           // then checked by the web session itself in "reset_password_with_words").
                           size_t num_separators = 0;

                           for( size_t i = 0; i < cws_params.passwd.length( ); i++ )
                           {
                              if( cws_params.passwd[ i ] == ':' )
                                 ++num_separators;
                           }

                           if( num_separators == 3 )
                           {
                              if( ( cws_params.access != g_cws_admin_token ) && !has_user_info( cws_params.access ) )
                                 bad_credentials = true;
                           }
                           else if( !has_empty_user_hash( cws_params.access ) )
                              bad_credentials = true;
                           else if( !nominated.empty( ) && ( name != nominated ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Username must be '" + nominated + "' for this account.";
                           else if( has_user_name( name ) )
                              // FUTURE: This message should be handled as a server string message.
                              error = "Username '" + name + "' has already been taken.";
                           else
                           {
                              regex_chain expr( "^[a-z][-a-z0-9]{2,29}$&&^.*[^-]$&!^.*--.*$" );

                              if( expr.search( name ) != 0 )
                                 // FUTURE: This message should be handled as a server string message.
                                 error = "Username must start with 'a-z' followed by 'a-z' or '0-9' characters (optionally use '-' for separators).";
                           }
                        }
                     }
                     else if( !has_user_info( cws_params.access ) )
                        bad_credentials = true;

                     if( bad_credentials )
                        // FUTURE: This message should be handled as a server string message.
                        error = "User credentials are either invalid or incorrect.";
                  }
                  else
                  {
                     string name_and_value( c_query_param_name_passwd );

                     name_and_value += '=' + cws_params.passwd;

                     // FUTURE: This message should be handled as a server string message.
                     error = "Invalid base64 URL format in query parameter '" + name_and_value + "'.";
                  }
               }

               bool use_none_response = false;

               found = process_cws_request( request_type,
                endpoint_suffix, cws_params, use_none_response, response, error );
            }
            else if( http_document == c_echo_endpoint )
            {
               found = true;

               was_endpoint = true;

               string echo( http_qry_info.empty( ) ? "(empty parameters)" : http_qry_info );

               if( !is_json_output )
                  response = echo;
               else
                  response = "{\"parameters\":\"" + escaped_json( echo ) + "\"}";
            }
            else if( http_document == c_system_endpoint )
            {
               found = true;

               was_endpoint = true;

               string name( c_CIYAM );

               bool is_locked = false;

               if( !has_identity( &is_locked ) )
                  name = '*' + name + '*';
               else if( is_locked )
                  name = ':' + name + ':';

               string version( get_system_variable( e_special_var_version ) );

               string cipher;

#ifdef SSL_SUPPORT
               cipher = up_socket->crypto_cipher( );
#endif

               if( cipher.empty( ) )
                  cipher = "(NONE)";

               if( !is_json_output )
                  response = name + ' ' + version + ' ' + cipher;
               else
                  response = "{\"name\":\"" + name + "\", \"version\":\"" + version + "\", \"security\":\"" + cipher + "\"}";
            }
            else if( http_document == c_uptime_endpoint )
            {
               found = true;

               was_endpoint = true;

               int64_t started = from_string< int64_t >( get_system_variable( e_special_var_utm_at_start ) );

               int uptime = ( unix_time( ) - started );

               string uptime_formatted( format_duration( uptime, true, true ) );

               if( !is_json_output )
                  response = uptime_formatted;
               else
                  response = "{\"uptime\":\"" + uptime_formatted + "\"}";
            }
            else if( http_document == c_ip_addr_endpoint )
            {
               found = true;

               was_endpoint = true;

               string ip_addr_for( ip_addr );

               if( header_info.count( c_http_x_forwarded_for_header ) )
                  ip_addr_for = header_info[ c_http_x_forwarded_for_header ];

               // NOTE: The "token" query parameter supports
               // writing to "/tmp/ciyam/<token>.ip_addr" if
               // this file exists. If this is a "soft-link"
               // to a "ciyam.<name>.ip.log" file it can act
               // as a trigger for performing a DDNS update.
               if( params.count( c_query_param_name_token ) )
               {
                  string token( params[ c_query_param_name_token ] );

                  string token_file( c_tmp_ciyam_path );

                  token_file += '/' + token + c_ip_addr_file_ext;

                  if( file_exists( token_file ) )
                  {
                     string old_ip_addr_for( buffer_file( token_file ) );

                     if( ip_addr_for != old_ip_addr_for )
                        write_file( token_file, ip_addr_for );
                  }
                  else
                  {
                     // NOTE: Allows for a special case in order to "touch"
                     // the ".web_access_admin" file when is waiting to set
                     // the system identity (if "token" is a match for what
                     // is expected along with the requesting IP address).
                     if( has_system_variable( e_special_var_utm_web_reset )
                      && ( ip_addr == get_system_variable( e_special_var_web_admin_ip_addr ) ) )
                     {
                        string admin_web_access_file( c_web_access_prefix );

                        admin_web_access_file += c_admin;

                        string admin_web_pin_hash( get_system_variable( e_special_var_web_admin_pin_hash ) );

                        if( !admin_web_pin_hash.empty( ) && ( token == admin_web_pin_hash ) )
                        {
                           file_touch( admin_web_access_file );

                           ip_addr_for = string( ip_addr_for.length( ), 'X' );

                           set_system_variable( e_special_var_utm_web_reset, c_false_value );
                        }
                     }
                  }
               }

               if( !is_json_output )
                  response = ip_addr_for;
               else
                  response = "{\"ip_addr\":\"" + escaped_json( ip_addr_for ) + "\"}";
            }
            else if( http_document == c_unix_now_endpoint )
            {
               found = true;

               was_endpoint = true;

               string unix_now( to_string( unix_time( ) ) );

               if( !is_json_output )
                  response = unix_now;
               else
                  response = "{\"unix_now\":\"" + unix_now + "\"}";
            }
            else if( http_document == c_post_limit_endpoint )
            {
               found = true;

               was_endpoint = true;

               size_t val = g_max_post_data_allowed;

               string post_limit( !is_verbose ? to_string( val ) : format_bytes( val ) );

               if( !is_json_output )
                  response = post_limit;
               else
                  response = "{\"post_limit\":\"" + escaped_json( post_limit ) + "\"}";
            }
            else if( http_document == c_file_times_endpoint )
            {
               found = true;

               was_endpoint = true;

               // NOTE: When each of the files named ("names", separated by commas) last changed, so a page's files can be
               // checked against the node's in one request rather than one each (2026-11-29). A line "<unix time> <name>"
               // for each that is found ("web_file_time( )") - any other left out - or "[none]".
               vector< string > names;

               if( params.count( c_query_param_name_names ) )
                  split( params[ c_query_param_name_names ], names );

               string text, json;

               for( size_t i = 0; ( i < names.size( ) ) && ( i < c_file_times_names_max ); i++ )
               {
                  int64_t modified = 0;

                  if( !web_file_time( names[ i ], modified ) )
                     continue;

                  if( !text.empty( ) )
                  {
                     text += '\n';
                     json += ',';
                  }

                  text += to_string( modified ) + ' ' + names[ i ];

                  json += "\"" + escaped_json( names[ i ] ) + "\":\"" + to_string( modified ) + "\"";
               }

               if( !is_json_output )
                  response = !text.empty( ) ? text : string( c_file_times_none_response );
               else
                  response = "{\"file_times\":{" + json + "}}";
            }
         }

         int64_t head_size = 0;

         if( response.empty( ) )
         {
            string path( g_html_dir );

            // NOTE: It is expected that "html"
            // is most likely to be a soft-link
            // so use "file_target" in order to
            // determine the actual start path.
            string start( file_target( path ) );

            if( !http_document.empty( ) && ( http_document[ 0 ] != '/' ) )
               http_document = '/' + http_document;

            // NOTE: Decoded before any check, so each check sees the path as it will be opened - "%2E%2E" decoded
            // only after the check below would be ".." it never saw, and a "%00" would end the name that is opened
            // while the checks still read on past it (ISS-060 and ISS-061, 2026-11-28). A control character (a NUL
            // among them) is never part of a document's name, so one is refused outright.
            http_document = url_decode( http_document );

            bool has_control_char = false;

            for( size_t i = 0; i < http_document.size( ); i++ )
            {
               unsigned char ch = ( unsigned char )http_document[ i ];

               if( ( ch < 0x20 ) || ( ch == 0x7f ) )
               {
                  has_control_char = true;

                  break;
               }
            }

            // NOTE: With a valid web session a document starting "(0)" is one of the user files ("(0)" in place of
            // the hidden ".user_files" which would otherwise not be found).
            bool is_user_file = false;

            if( has_valid_session && ( http_document.find( c_user_files_marker ) == 1 ) )
            {
               is_user_file = true;

               http_document.erase( 1, strlen( c_user_files_marker ) );
               http_document.insert( 1, c_user_files_dir );
            }

            bool rc = true;

            // NOTE: Do a sanity check to make sure that the document
            // being requested is actually below the start directory.
            // Although "rc" is not being checked after the call it's
            // needed to prevent an exception from being thrown (when
            // the path does not exist).
            string check_path( absolute_path( path + http_document, &rc ) );

            string start_dir( start );

            if( start_dir.empty( ) || ( start_dir[ start_dir.length( ) - 1 ] != '/' ) )
               start_dir += '/';

            // NOTE: Below the start directory itself, not merely starting with its name ("html2" is not in "html").
            bool allowed = !has_control_char && ( ( check_path + '/' ).find( start_dir ) == 0 );

            // NOTE: A user file must also be below the user files directory - so "(0)/../" can't reach the rest.
            if( is_user_file )
               allowed = allowed && ( check_path.find( start_dir + string( c_user_files_dir ) + '/' ) == 0 );

            if( !allowed && !has_control_char && !is_user_file )
            {
               guard g( g_mutex );

               string links_file( start + '/' );

               links_file += c_links_file;

               // NOTE: As soft-links in or below the start directory could be
               // used (especially for a development environment) in order for
               // these to also be allowed they must be included in a ".links"
               // file with an absolute path per line as per the following:
               //
               // /home/admin/ciyam/proto/
               // /home/admin/ciyam/webui/
               //
               if( file_has_changed( links_file.c_str( ), g_links_file_mod ) )
               {
                  g_links.clear( );

                  if( file_exists( links_file ) )
                     buffer_file_lines( links_file, g_links );
               }

               for( size_t i = 0; i < g_links.size( ); i++ )
               {
                  if( check_path.find( g_links[ i ] ) == 0 )
                  {
                     allowed = true;

                     break;
                  }
               }
            }

            if( allowed )
            {
               found = file_exists( path + http_document );

               // NOTE: Ensures that hidden files stay hidden - for a user file, those below the user's own folder
               // ("/.user_files/<user>/..."), the folder itself being hidden.
               string visible_part( http_document );

               if( is_user_file )
               {
                  string::size_type pos = http_document.find( '/', strlen( c_user_files_dir ) + 2 );

                  visible_part = ( pos == string::npos ) ? string( "/." ) : http_document.substr( pos );
               }

               if( visible_part.find( "/." ) != string::npos )
                  found = false;

               // NOTE: A user's "private" folder is theirs alone - any session may read the rest of their files, as most
               // will be their messages' attachments (2026-11-29). Checked on the path as it is opened, so "//private"
               // and the like can't pass it by.
               if( found && is_user_file )
               {
                  string user_and_rest( check_path.substr( start_dir.length( ) + strlen( c_user_files_dir ) + 1 ) );

                  string::size_type pos = user_and_rest.find( '/' );

                  string private_prefix( string( c_user_files_private_dir ) + '/' );

                  if( ( pos != string::npos ) && ( user_and_rest.find( private_prefix, pos + 1 ) == pos + 1 ) )
                  {
                     // NOTE: The "user" is only still set if it was verified (with its "uuid"), and "access" won't
                     // then have been, so is not to be taken as whose session it is (2026-12-29).
                     string user_name( user );

                     if( user_name.empty( ) )
                        user_name = ( access == g_cws_admin_token ) ? string( c_admin ) : get_user_name( access );

                     if( user_and_rest.substr( 0, pos ) != user_name )
                        found = false;
                  }
               }

               if( found )
               {
                  string name_check( http_document );

                  string::size_type pos = name_check.rfind( '/' );

                  name_check.erase( 0, pos + 1 );

                  // NOTE: A user's keys are never found (whatever the name or even case
                  // of the extension) as they are only available to their owner through
                  // the CWS "user-keys" endpoint.
                  pos = name_check.rfind( '.' );

                  if( ( pos != string::npos ) && ( lower( name_check.substr( pos + 1 ) ) == c_ext_keys ) )
                     found = false;

                  pos = name_check.find( c_ciyam_prefix );

                  // NOTE: If the requested file is in the form of either:
                  //
                  // <path>/ciyam_#####.js
                  // <path>/ciyam_#####.list
                  //
                  // then will set as being not found if the IP address of
                  // the requester does not match an existing CWS session.
                  if( pos == 0 )
                  {
                     name_check.erase( 0, CONST_LENGTH( c_ciyam_prefix ) );

                     pos = name_check.rfind( '.' );

                     if( pos != string::npos )
                     {
                        string ext( name_check.substr( pos + 1 ) );

                        name_check.erase( pos );

                        if( ( name_check.length( ) == c_cws_access_length )
                         && ( ( ext == c_ext_js ) || ( ext == c_ext_list ) ) )
                        {
                           pos = name_check.find_first_not_of( "0123456789" );

                           if( ( pos == string::npos ) && !ip_addr_belongs_to_a_web_session( ip_addr ) )
                              found = false;
                        }
                     }
                  }
               }

               if( found )
               {
                  string extension;

#ifdef DEBUG
                  cerr << "\n(found '" << http_document << "')" << endl;
#endif
                  string::size_type ext_pos = http_document.rfind( '.' );

                  if( ext_pos != string::npos )
                     extension = http_document.substr( ext_pos + 1 );

                  date_time doc_modified( last_modification_time( path + http_document ) );

                  if( header_info.count( c_http_if_modified_since_header ) )
                  {
                     string gmt_date_time( header_info[ c_http_if_modified_since_header ] );

                     try
                     {
                        date_time doc_last_modified( gmt_date_time );

                        if( doc_modified == doc_last_modified )
                        {
                           unchanged = true;

                           has_content_type = true;

                           osstr << c_http_1_1 << ' ' << c_http_304_Not_Mod << c_crlf << c_crlf;
                        }
                     }
                     catch( exception& x )
                     {
                        // NOTE: If format is invalid then just ignores it.
#ifdef DEBUG
                        cerr << "http_request error: " << x.what( ) << endl;
#endif
                     }
                  }

                  if( !unchanged )
                  {
                     string formatted_document_dtm( format_date_time( doc_modified ) );

                     has_content_type = true;

                     bool use_gzip = false;
                     bool is_compressible = false;

#ifdef ZLIB_SUPPORT
                     // NOTE: The node's own text files are sent compressed to a browser that takes it - about a quarter of
                     // their size, which matters most on a phone over mobile data (2026-12-08). A user's file is sent as is.
                     if( !is_user_file && ( ( extension == c_ext_js ) || ( extension == c_ext_css ) || ( extension == c_ext_htm )
                      || ( extension == c_ext_svg ) || ( extension == c_ext_form ) || ( extension == c_ext_html ) ) )
                        is_compressible = true;

                     if( is_compressible && ( request_type != e_http_request_type_head )
                      && header_info.count( c_http_accept_encoding_header )
                      && ( header_info[ c_http_accept_encoding_header ].find( c_http_encoding_gzip ) != string::npos ) )
                        use_gzip = true;
#endif

                     osstr << c_http_1_1 << ' ' << c_http_200_OK
                      << c_crlf << c_http_server_prefix << g_server_id
                      << c_crlf << c_http_date_prefix << formatted_dtm
                      << c_crlf << c_http_modified_prefix << formatted_document_dtm << c_crlf;

                     if( !request_id.empty( ) )
                        osstr << c_http_x_request_id_prefix << request_id << c_crlf;

                     if( ( extension == c_ext_js ) || ( extension == c_ext_css )
                      || ( extension == c_ext_form ) || ( extension == c_ext_html ) )
                        osstr << c_http_cache_control_prefix << c_http_cache_control_no_cache << c_crlf;

                     if( request_type != e_http_request_type_head )
                        osstr << c_http_connection_header_info << c_crlf << c_http_keep_alive_header_info << c_crlf;

                     osstr << c_http_content_type_prefix;

                     if( extension == c_ext_js )
                        osstr << c_http_content_type_text_javascript;
                     else if( extension == c_ext_css )
                        osstr << c_http_content_type_text_css_utf8;
                     else if( extension == c_ext_gif )
                        osstr << c_http_content_type_image_gif;
                     else if( extension == c_ext_jpg )
                        osstr << c_http_content_type_image_jpg;
                     else if( extension == c_ext_png )
                        osstr << c_http_content_type_image_png;
                     else if( extension == c_ext_svg )
                        osstr << c_http_content_type_image_svg;
                     else if( extension == c_ext_ttf )
                        osstr << c_http_content_type_font_ttf;
                     else if( extension == c_ext_woff )
                        osstr << c_http_content_type_font_woff;
                     else if( extension == c_ext_woff2 )
                        osstr << c_http_content_type_font_woff2;
                     else if( ( extension == c_ext_htm ) || ( extension == c_ext_html ) )
                        osstr << c_http_content_type_text_html_utf8;
                     else
                        osstr << c_http_content_type_text_plain_utf8;

                     osstr << c_crlf;

                     if( use_gzip )
                        osstr << c_http_gzip_header_info << c_crlf;

                     if( is_compressible )
                        osstr << c_http_vary_header_info << c_crlf;

                     // NOTE: The node's own pages can only be put in a frame by each other, so that no
                     // other site can show one inside a page of its own (2026-12-29).
                     if( ( extension == c_ext_htm ) || ( extension == c_ext_html ) )
                        osstr << c_http_frame_self_header_info << c_crlf;

                     // NOTE: A user file is only ever the type it is served as, and is downloaded rather than opened
                     // (a picture aside) so an uploaded ".html", or an ".svg" (which can hold a script), can never be
                     // run as one of the node's own pages (2026-11-29).
                     if( is_user_file )
                     {
                        osstr << c_http_no_sniff_header_info << c_crlf;

                        if( ( extension != c_ext_gif ) && ( extension != c_ext_jpg ) && ( extension != c_ext_png ) )
                           osstr << c_http_attachment_header_info << c_crlf;
                     }

                     // NOTE: No need to buffer file content if the
                     // request type is "HEAD" (but sets "response"
                     // to "dummy" so checking if empty will work).
                     if( request_type == e_http_request_type_head )
                     {
                        response = c_dummy;

                        head_size = file_size( path + http_document );
                     }
#ifdef ZLIB_SUPPORT
                     // NOTE: Sent whole once compressed - the largest of the node's own files is well under a megabyte.
                     else if( use_gzip )
                        response = gzipped_file( path + http_document );
#endif
                     else
                     {
                        // NOTE: Large files are sent in chunks while small ones are fully buffered.
                        if( file_size( path + http_document ) >= ( c_large_file_buffer_size * 10 ) )
                           large_file_name = path + http_document;
                        else
                           response = buffer_file( path + http_document );
                     }
                  }
               }
               else
               {
                  guard g( g_mutex );

                  string redirects_file( path + '/' + string( c_redirects_file ) );

                  // NOTE: The ".redirects" file is an optional mapping
                  // file where each line is in the following format:
                  //
                  // /src /dest
                  //
                  // Some examples are as follows:
                  //
                  // /old_dir /new_dir
                  // /old_dir /new_page.html
                  // /old_page.html /new_page.html
                  //
                  if( file_has_changed( redirects_file.c_str( ), g_redirects_file_mod ) )
                  {
                     g_redirects.clear( );

                     if( file_exists( redirects_file ) )
                     {
                        string redirect_info( buffer_file( redirects_file ) );

                        vector< string > redirect_lines;

                        if( !redirect_info.empty( ) )
                        {
                           split( redirect_info, redirect_lines, '\n' );

                           for( size_t i = 0; i < redirect_lines.size( ); i++ )
                           {
                              string next_line( redirect_lines[ i ] );

                              string::size_type pos = next_line.find( ' ' );

                              if( pos != string::npos )
                              {
                                 string src( next_line.substr( 0, pos ) );
                                 string dest( next_line.substr( pos + 1 ) );

                                 if( !dest.empty( ) )
                                    g_redirects.insert( make_pair( src, dest ) );
                              }
                           }
                        }
                     }
                  }

                  string possibly_expected( http_document + '/' + string( c_index_html ) );

                  if( file_exists( path + possibly_expected ) )
                     moved_document = possibly_expected;
                  else
                  {
                     string check_document( http_document );

                     size_t len = check_document.length( );

                     // NOTE: Allow for a trailing underbar to be used to test
                     // a redirect while the original file is still available.
                     if( ( len > 1 ) && ( check_document[ len - 1 ] == '_' ) )
                     {
                        check_document.erase( len - 1 );

                        possibly_expected = check_document + '/' + string( c_index_html );
                     }

                     if( g_redirects.count( check_document ) )
                        moved_document = g_redirects[ check_document ];
                     else if( g_redirects.count( possibly_expected ) )
                        moved_document = g_redirects[ possibly_expected ];
                  }
               }
            }
         }

         if( found )
         {
            bool empty_but_not_unchanged = false;

            if( !unchanged && response.empty( ) )
               empty_but_not_unchanged = true;

            if( !has_content_type )
            {
               osstr << c_http_1_1 << ' ' << c_http_200_OK << c_crlf
                << c_http_server_prefix << g_server_id << c_crlf << c_http_date_prefix << formatted_dtm << c_crlf;

               osstr << c_http_access_control_allow_origin_all << c_crlf;

               if( !request_id.empty( ) )
                  osstr << c_http_x_request_id_prefix << request_id << c_crlf;

               osstr << c_http_content_type_prefix;

               if( empty_but_not_unchanged )
                  osstr << c_http_content_type_text_html_utf8;
               else
               {
                  if( !is_json_output )
                     osstr << c_http_content_type_text_plain_utf8;
                  else
                     osstr << c_http_content_type_application_json;
               }

               osstr << c_crlf;
            }

            if( large_file_name.empty( ) )
            {
               if( empty_but_not_unchanged )
                  response = c_html_test_response;
               else if( was_endpoint && !response.empty( ) && !has_format_parameter )
                  response += '\n';
            }

            if( !response.empty( ) )
            {
               osstr << c_http_content_length_prefix;

               if( head_size )
                  osstr << head_size;
               else
                  osstr << to_string( response.length( ) );

               osstr << c_crlf << c_crlf;

               // NOTE: If the handling a "HEAD" request then
               // output the headers but no response content.
               if( request_type != e_http_request_type_head )
                  osstr << response;
            }
            else if( !large_file_name.empty( ) )
            {
               osstr << c_http_content_length_prefix;

               osstr << file_size( large_file_name );

               osstr << c_crlf << c_crlf;
            }
         }
         else if( !error.empty( ) )
         {
            // NOTE: For regression tests setting the system variable
            // "@no_http_delays" is used for skipping "error delays".
            if( !has_system_variable( e_special_var_no_http_delays ) )
               msleep( c_error_response_delay );

            if( !is_json_output )
               error = "Error: " + error;
            else
               error = "{\"error\":\"" + escaped_json( error ) + "\"}";

            if( !has_format_parameter )
               error += "\n";

            osstr << c_http_1_1 << ' ' << c_http_400_Bad_Req << c_crlf
             << c_http_content_type_prefix << c_http_content_type_text_plain_utf8 << c_crlf
             << c_http_content_length_prefix << to_string( error.length( ) ) << c_crlf << c_crlf << error;
         }
         else
         {
            bool has_moved = !moved_document.empty( );

            string moved_document_url;

            if( !has_moved )
            {
               bool has_file_extension = ( http_document.find( '.' ) != string::npos );

               response = ( has_file_extension ? c_not_found_html_response : c_not_endpoint_html_response );

               replace( response, c_replace_document_marker, escaped_html( http_document ) );
            }
            else
            {
               moved_document_url = protocol_prefix
                + header_info[ c_http_host_header ] + moved_document;

               response = c_has_moved_html_response;

               replace( response, c_replace_document_marker, escaped_html( moved_document_url ) );
            }

            if( !has_format_parameter )
               response += "\n";

            osstr << c_http_1_1 << ' '
             << ( has_moved ? c_http_301_Moved : c_http_404_Not_Found ) << c_crlf
             << c_http_server_prefix << g_server_id << c_crlf << c_http_date_prefix << formatted_dtm << c_crlf;

            if( has_moved )
               osstr << c_http_location_prefix << moved_document_url << c_crlf;

            osstr << c_http_content_type_prefix << c_http_content_type_text_html_utf8 << c_crlf;

            osstr << c_http_content_length_prefix << to_string( response.length( ) ) << c_crlf << c_crlf << response;
         }

         response = osstr.str( );

         TRACE_LOG( TRACE_DETAILS | TRACE_SESSION,
          to_comparable_string( handler, false, 8 )
          + " - (responding with " + to_string( response.length( ) ) + " bytes)" );

         up_socket->send_n( ( unsigned char* )response.data( ), response.length( ), c_response_timeout );

         if( !large_file_name.empty( ) )
         {
            unsigned char buffer[ c_large_file_buffer_size ];

            size_t file_length = file_size( large_file_name );

            ifstream inpf( large_file_name.c_str( ), ios::in | ios::binary );

            if( !inpf )
               throw runtime_error( "unexpected error opening '" + large_file_name + "' for reading" );

            TRACE_LOG( TRACE_DETAILS | TRACE_SESSION,
             to_comparable_string( handler, false, 8 )
             + " - [*** sending file data ***] '" + large_file_name + "' (" + format_bytes( file_length ) + ")" );

            bool had_error = false;

            size_t empty_chunks = 0;

            size_t chunk_size = 0;
            size_t chunk_remaining = 0;

            size_t total_sent = 0;
            size_t total_remaining = file_length;

            while( total_remaining )
            {
#ifdef DEBUG
               cerr << "total_sent = " << total_sent << endl;
               cerr << "total_remaining = " << total_remaining << endl;
#endif

               if( !chunk_remaining )
               {
                  chunk_size = chunk_remaining = min( c_large_file_buffer_size, total_remaining );

                  if( !inpf.read( ( char* )buffer, chunk_remaining ) )
                     throw runtime_error( "unexpected error reading from '" + large_file_name + "'" );
               }

               int next_chunk = up_socket->send_n(
                buffer + ( chunk_size - chunk_remaining ), chunk_remaining, c_subsequent_timeout );

#ifdef DEBUG
               cerr << "next_chunk = " << next_chunk << '\n' << endl;
#endif
               if( next_chunk < 0 )
                  had_error = true;
               else
               {
                  chunk_remaining -= next_chunk;

                  total_sent += next_chunk;
                  total_remaining -= next_chunk;

                  if( next_chunk == 0 )
                  {
                     if( ++empty_chunks > c_max_empty_chunks )
                        had_error = true;
                  }
                  else
                     empty_chunks = 0;
               }

               if( had_error )
               {
                  error = "unexpected error occurred sending data for '" + large_file_name + "'";

                  break;
               }
            }
         }

         // NOTE: If some of the post data was not read then
         // close as it would be taken for another request.
         if( was_endpoint || has_unread_data )
            break;
      }
   }
   catch( exception& x )
   {
      handler_error = x.what( );

#ifdef DEBUG
      cerr << "\nhttp_request error: " << handler_error << endl;
#endif

      TRACE_LOG( TRACE_INITIAL | TRACE_SESSION,
       string( "http_request error: " ) + handler_error );
   }
   catch( ... )
   {
      handler_error = "unexpected exception";

#ifdef DEBUG
      cerr << "\nhttp_request error: " << handler_error << endl;
#endif

      TRACE_LOG( TRACE_INITIAL | TRACE_SESSION,
       string( "http_request error: " + handler_error ) );
   }

   if( *up_socket && !handler_error.empty( ) )
   {
      msleep( c_error_response_delay );

      handler_error = "Error: " + handler_error + "\n";

      ostringstream osstr;

      osstr << c_http_1_1 << ' ' << c_http_500_Internal_Error << c_crlf
       << c_http_content_type_prefix << c_http_content_type_text_plain_utf8 << c_crlf
       << c_http_content_length_prefix << to_string( handler_error.length( ) ) << c_crlf << c_crlf << handler_error;

      string response( osstr.str( ) );

      up_socket->send_n( ( unsigned char* )response.data( ), response.length( ), c_response_timeout );
   }

   up_socket->close( );
#ifdef DEBUG
   cerr << "\n*** finished request/response ***" << endl;
#endif
}

void http_request_handler::on_start( )
{
   if( init_connection( ) )
      process_requests( );

   delete this;
}

#ifdef SSL_SUPPORT
void init_request_handler( ssl_socket* p_socket, const string& address )
#else
void init_request_handler( tcp_socket* p_socket, const string& address )
#endif
{
   try
   {
      http_request_handler* p_handler = new http_request_handler( p_socket, address );

      // NOTE: A connection that is yet to send its first request has a thread that
      // is waiting for it so will not allow for too many of these at once.
      if( g_server_shutdown || ( g_waiting_handlers > c_max_waiting_handlers ) )
      {
         p_socket->close( );

         delete p_handler;
      }
      else
         p_handler->start( );
   }
   catch( exception& x )
   {
#ifdef DEBUG
      cerr << "init_request_handler: " << x.what( ) << endl;
#else
      TRACE_LOG( TRACE_INITIAL | TRACE_SESSION, string( "init_request_handler: " ) + x.what( ) );
#endif
   }
   catch( ... )
   {
#ifdef DEBUG
      cerr << "init_request_handler: unexpected exception occurred" << endl;
#else
      TRACE_LOG( TRACE_INITIAL | TRACE_SESSION, string( "init_request_handler: unexpected exception occurred" ) );
#endif
   }
}

http_listener::http_listener( int port, bool has_auto )
 :
 port( port ),
 has_auto( has_auto )
{
   ++g_active_listeners;
}

http_listener::~http_listener( )
{
   --g_active_listeners;
}

void http_listener::on_start( )
{
   bool started = false;

   string listener_web_rest( "web_rest" );

   try
   {
      if( has_auto )
      {
         bool found_auto_script = false;

         for( size_t i = 0; i < 10; i++ )
         {
            if( has_system_variable( e_special_var_auto_script ) )
            {
               found_auto_script = true;

               break;
            }

            msleep( 150 );
         }

         if( !found_auto_script )
            throw runtime_error( "unexpected auto_script session was not found" );
      }

      tcp_socket s;

      bool okay = s.open( );

      if( !okay )
         throw runtime_error( "unable to open socket for port #" + to_string( port ) );

      ip_address address( port );

      s.set_reuse_addr( );

      okay = s.bind( address );

      if( !okay )
         throw runtime_error( "unable to bind address to port #" + to_string( port ) );

      okay = s.listen( );

      if( !okay )
         throw runtime_error( "unable to start listening on port #" + to_string( port ) );

      listener_registration registration( port, listener_web_rest );

      TRACE_LOG( TRACE_MINIMAL, listener_web_rest + " listener started on tcp port " + to_string( port ) );

      started = true;

      g_html_dir = c_html;

      g_none_tag = '<' + string( c_none ) + '>';
      g_none_var = get_special_var_name( e_special_var_none );

      g_server_id = string( c_CIYAM );

      g_version_string = get_system_variable( e_special_var_version );

      if( !g_version_string.empty( ) )
         g_server_id += " (" + g_version_string + ")";

      g_max_post_data_allowed = get_max_http_post_allowed( );

      string admin_web_access_file( c_web_access_prefix );

      admin_web_access_file += c_admin;

      g_cws_admin_token = opt_buffer_file( admin_web_access_file );

      g_cws_admin_device = opt_buffer_file( c_web_device_name_admin );

      // NOTE: Uses a ';' prefix to be treated as a comment if is accidentally executed.
      g_web_session_check = ';' + get_special_var_name( e_special_var_web_session_check );

      g_cws_endpoint_prefix = string( c_cws_endpoint ) + '/';

      g_cws_username_for_prefix = get_special_var_name( e_special_var_cws_username_for ) + '_';

      string admin_access_file( c_web_access_prefix );

      admin_access_file += c_admin;

      size_t check_count = !file_exists( c_ciyam_server_sid_file );

      if( check_count && file_exists( admin_access_file ) )
      {
         int64_t tm_val = last_modification_time( admin_access_file );

         int64_t tm_now = unix_time( );

         tm_val += c_admin_identity_expiry_seconds;

         if( tm_now < tm_val )
            set_system_variable( e_special_var_utm_web_reset, to_string( tm_val ) );
      }

      while( true )
      {
         if( g_server_shutdown )
         {
            if( !g_active_handlers )
               break;
            else
            {
               msleep( c_shutdown_timeout );

               continue;
            }
         }

         // NOTE: Will only check for an expired
         // admin PIN when there are no handlers
         // active and no system identity file.
         if( check_count && !g_active_handlers )
         {
            if( ++check_count > c_admin_access_check_cycles )
            {
               check_count = !file_exists( c_ciyam_server_sid_file );

               if( check_count && file_exists( admin_access_file ) )
               {
                  int64_t tm_now = unix_time( );

                  int64_t tm_val = last_modification_time( admin_access_file );

                  if( tm_now > tm_val )
                  {
                     int64_t elapsed = ( tm_now - tm_val );

                     // NOTE: If the admin PIN had been created with
                     // no system identity file appearing within the
                     // expiry time frame then will remove access in
                     // order to restart the system setup workflow.
                     if( elapsed > c_admin_identity_expiry_seconds )
                     {
                        string pin( buffer_file( admin_access_file ) );

                        string admin_pin_file( c_web_access_prefix );

                        admin_pin_file += pin;

                        file_remove( admin_pin_file );
                        file_remove( admin_access_file );

                        set_system_variable( e_special_var_utm_web_reset, "" );
                     }
                     else
                     {
                        string utm_web_reset(
                         get_system_variable( e_special_var_utm_web_reset ) );

                        if( utm_web_reset.empty( ) || ( utm_web_reset == c_false_value ) )
                           set_system_variable( e_special_var_utm_web_reset,
                            to_string( tm_val + c_admin_identity_expiry_seconds ) );
                     }
                  }
               }
            }
         }

#ifdef SSL_SUPPORT
         unique_ptr< ssl_socket > up_socket( new ssl_socket( s.accept( address, c_accept_timeout ) ) );
#else
         unique_ptr< tcp_socket > up_socket( new tcp_socket( s.accept( address, c_accept_timeout ) ) );
#endif

         if( *up_socket )
         {
            if( file_exists( c_cws_force_admin_update ) )
            {
               g_cws_admin_token = opt_buffer_file( admin_web_access_file );
               g_cws_admin_device = opt_buffer_file( c_web_device_name_admin );

               file_remove( c_cws_force_admin_update );
            }

            init_request_handler( up_socket.release( ), address.get_addr_string( ) );
         }
      }
   }
   catch( exception& x )
   {
#ifdef DEBUG
      cerr << "http_listener error: " << x.what( ) << endl;
#endif
      TRACE_LOG( TRACE_MINIMAL, string( "http_listener error: " ) + x.what( ) );
   }
   catch( ... )
   {
#ifdef DEBUG
      cerr << "unexpected http_listener exception" << endl;
#endif
      TRACE_LOG( TRACE_MINIMAL, "http_listener error: unexpected unknown exception caught" );
   }

   if( started )
      TRACE_LOG( TRACE_MINIMAL, listener_web_rest + " listener finished (tcp port " + to_string( port ) + ")" );

   delete this;
}

void init_http_handler( int port, bool has_auto )
{
   http_listener* p_http_listener = new http_listener( port, has_auto );

   p_http_listener->start( );
}
