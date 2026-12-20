// Copyright (c) 2004-2012 CIYAM Pty. Ltd. ACN 093 704 539
// Copyright (c) 2012-2026 CIYAM Developers
//
// Distributed under the MIT/X11 software license, please refer to the file license.txt
// in the root project directory or http://www.opensource.org/licenses/mit-license.php.

#ifdef PRECOMPILE_H
#  include "precompile.h"
#endif
#pragma hdrstop

#ifndef HAS_PRECOMPILED_STD_HEADERS
#  include <ctype.h>
#  include <cstring>
#  include <memory>
#  include <fstream>
#  include <sstream>
#  include <iostream>
#  include <stdexcept>
#  ifdef __GNUG__
#     include <unistd.h>
#  endif
#endif

#include "console_commands.h"

#include "regex.h"
#include "base64.h"
#include "config.h"
#include "format.h"
#include "macros.h"
#include "sha256.h"
#include "console.h"
#include "pointers.h"
#include "date_time.h"
#include "utilities.h"
#include "crypto_keys.h"
#include "fs_iterator.h"
#include "crypt_stream.h"

#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
extern "C"
{
#     include <readline/history.h>
#     include <readline/readline.h>
}
#  endif
#endif

using namespace std;

namespace
{

const int c_max_args = 10;

const int c_max_usage_width = 84;

const int c_bad_system_exit = 999;

const size_t c_max_pwd_size = 128;

const char c_option_prefix = '-';

const size_t c_max_secret_keys = 10000;

const size_t c_default_max_history = 5000;

constexpr const char* c_op_eq = "=";
constexpr const char* c_op_gt = ">";
constexpr const char* c_op_lt = "<";
constexpr const char* c_op_or = "|";
constexpr const char* c_op_and = "&";
constexpr const char* c_op_neq = "!=";
constexpr const char* c_op_gteq = ">=";
constexpr const char* c_op_lteq = "<=";

constexpr const char* c_help_command = "help";

constexpr const char* c_up_one_prefix = "^^";

constexpr const char* c_ansi_normal = "\033[0m";
constexpr const char* c_ansi_white_bold = "\033[37;1m";
constexpr const char* c_ansi_esc_up_one_line = "\033[1A";

constexpr const char* c_has_more = "!";

constexpr const char* c_retain_all = "*";

constexpr const char* c_env_var_sp = "SP";

constexpr const char* c_env_var_term = "TERM";

constexpr const char* c_env_var_error = "ERROR";
constexpr const char* c_env_var_output = "OUTPUT";

constexpr const char* c_env_var_ciyam_fissile = "CIYAM_FISSILE";
constexpr const char* c_env_var_ciyam_key_pressed = "CIYAM_KEY_PRESSED";
constexpr const char* c_env_var_ciyam_no_progress = "CIYAM_NO_PROGRESS";
constexpr const char* c_env_var_ciyam_use_default = "CIYAM_USE_DEFAULT";
constexpr const char* c_env_var_ciyam_nested_level = "CIYAM_NESTED_LEVEL";
constexpr const char* c_env_var_ciyam_pause_seconds = "CIYAM_PAUSE_SECONDS";
constexpr const char* c_env_var_ciyam_choice_lot_num = "CIYAM_CHOICE_LOT_NUM";
constexpr const char* c_env_var_ciyam_dummy_variable = "CIYAM_DUMMY_VARIABLE";
constexpr const char* c_env_var_ciyam_pwd_append_len = "CIYAM_PWD_APPEND_LEN";
constexpr const char* c_env_var_ciyam_default_seconds = "CIYAM_DEFAULT_SECONDS";
constexpr const char* c_env_var_ciyam_password_append = "CIYAM_PASSWORD_APPEND";
constexpr const char* c_env_var_ciyam_choice_lot_limit = "CIYAM_CHOICE_LOT_LIMIT";
constexpr const char* c_env_var_ciyam_choice_output_replace = "CIYAM_CHOICE_OUTPUT_REPLACE";

constexpr const char* c_default_value_prompt = "VALUE=";

const char c_read_input_prefix = '<';
const char c_write_output_prefix = '>';
const char c_quiet_command_prefix = '.';
const char c_output_command_usage = '?';
const char c_forget_command_prefix = '-';
const char c_ignore_command_prefix = '+';
const char c_prompted_input_prefix = '&';
const char c_system_command_prefix = '~';
const char c_comment_command_prefix = ';';
const char c_envcond_command_prefix = '@';
const char c_history_command_prefix = '!';
const char c_message_command_prefix = '#';
const char c_special_command_prefix = ':';
const char c_env_assign_fissile_prefix = '*';
const char c_env_assign_function_prefix = '@';
const char c_environment_variable_assign = '=';
const char c_pause_message_command_prefix = '^';
const char c_environment_variable_marker_1 = '$';
const char c_environment_variable_marker_2 = '%';

constexpr const char* c_env_var_system_retval = "SYSTEM_RETVAL";
constexpr const char* c_env_var_progress_prefix = "PROGRESS_PREFIX";

constexpr const char* c_non_command_prefix = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_";

constexpr const char* c_unix_time = "unix";

constexpr const char* c_function_date = "date";
constexpr const char* c_function_file = "file";
constexpr const char* c_function_line = "line";
constexpr const char* c_function_bytes = "bytes";
constexpr const char* c_function_crypt = "crypt";
constexpr const char* c_function_files = "files";
constexpr const char* c_function_lower = "lower";
constexpr const char* c_function_paths = "paths";
constexpr const char* c_function_regex = "regex";
constexpr const char* c_function_upper = "upper";
constexpr const char* c_function_aschex = "aschex";
constexpr const char* c_function_dechex = "dechex";
constexpr const char* c_function_eraser = "eraser";
constexpr const char* c_function_hexasc = "hexasc";
constexpr const char* c_function_hexbig = "hexbig";
constexpr const char* c_function_hexdec = "hexdec";
constexpr const char* c_function_hexlit = "hexlit";
constexpr const char* c_function_padlen = "padlen";
constexpr const char* c_function_public = "public";
constexpr const char* c_function_repstr = "repstr";
constexpr const char* c_function_secret = "secret";
constexpr const char* c_function_sha256 = "sha256";
constexpr const char* c_function_shared = "shared";
constexpr const char* c_function_strlen = "strlen";
constexpr const char* c_function_strlit = "strlit";
constexpr const char* c_function_strpos = "strpos";
constexpr const char* c_function_substr = "substr";
constexpr const char* c_function_base64 = "base64";
constexpr const char* c_function_entropy = "entropy";
constexpr const char* c_function_hmac256 = "hmac256";
constexpr const char* c_function_reverse = "reverse";
constexpr const char* c_function_duration = "duration";
constexpr const char* c_function_filename = "filename";
constexpr const char* c_function_fullpath = "fullpath";
constexpr const char* c_function_password = "password";
constexpr const char* c_function_set_sort = "set_sort";
constexpr const char* c_function_set_all_in = "set_all_in";
constexpr const char* c_function_set_not_in = "set_not_in";

constexpr const char* c_cond_prefix_1 = "@if";
constexpr const char* c_cond_prefix_2 = "@el";

constexpr const char* c_envcond_brace_lft = "{";
constexpr const char* c_envcond_brace_rgt = "}";

constexpr const char* c_envcond_command_if = "if";
constexpr const char* c_envcond_command_elif = "elif";
constexpr const char* c_envcond_command_else = "else";
constexpr const char* c_envcond_command_ifeq = "ifeq";
constexpr const char* c_envcond_command_skip = "skip";
constexpr const char* c_envcond_command_depth = "depth";
constexpr const char* c_envcond_command_endif = "endif";
constexpr const char* c_envcond_command_ifdef = "ifdef";
constexpr const char* c_envcond_command_ifneq = "ifneq";
constexpr const char* c_envcond_command_label = "label";
constexpr const char* c_envcond_command_ifndef = "ifndef";
constexpr const char* c_envcond_command_retain = "retain";

constexpr const char* c_cmd_echo = "echo";
constexpr const char* c_cmd_quiet = "quiet";
constexpr const char* c_cmd_monitor = "monitor";
constexpr const char* c_cmd_no_pause = "no_pause";
constexpr const char* c_cmd_no_prompt = "no_prompt";
constexpr const char* c_cmd_no_stderr = "no_stderr";
constexpr const char* c_cmd_no_progress = "no_progress";

command_definition startup_command_definitions[ ] =
{
   { c_cmd_echo, "", "switch on local echo of input" },
   { c_cmd_quiet, "", "switch on quiet operating mode" },
   { c_cmd_monitor, "", "switch on progress monitoring" },
   { "", "", "" },
   { c_cmd_no_pause, "", "switch off support for pausing" },
   { c_cmd_no_prompt, "", "switch off console command prompt" },
   { c_cmd_no_stderr, "", "switch off outputting errors to stderr" },
   { "", "", "" },
   { c_cmd_no_progress, "", "switch off outputting progress messages" }
};

constexpr const char* c_command_prompt = "\n> ";

constexpr const char* c_message_press_any_key = "(press any key to continue)...";
constexpr const char* c_message_press_any_key_or_wait = "Press any key to continue or wait for";

void system_command( const char* p_cmd )
{
   int rc = system( p_cmd );

   if( WIFEXITED( rc ) )
      rc = WEXITSTATUS( rc );
   else
      rc = c_bad_system_exit;

   set_environment_variable( c_env_var_system_retval, to_string( rc ) );
}

void split_all_extras( const string& all_extras, vector< string >& includes, vector< string >& excludes )
{
   if( !all_extras.empty( ) )
   {
      vector< string > extras;

      split( all_extras, extras );

      for( size_t i = 0; i < extras.size( ); i++ )
      {
         string next( extras[ i ] );

         if( !next.empty( ) )
         {
            // NOTE: An include can begin with "\^" to
            // not be confused as being an exclude.
            if( next[ 0 ] != '^' )
               includes.push_back( unescaped( next ) );
            else
               excludes.push_back( next.substr( 1 ) );
         }
      }
   }
}

bool should_be_included( const string& name, const vector< string >& includes, const vector< string >& excludes )
{
   bool found = false;

   if( !excludes.empty( ) )
   {
      for( size_t i = 0; i < excludes.size( ); i++ )
      {
         string next( excludes[ i ] );

         if( next == name )
         {
            found = true;

            break;
         }
         else if( wildcard_match( next, name ) )
         {
            found = true;

            break;
         }
      }
   }

   if( found )
      return false;

   if( includes.empty( ) )
      found = true;
   else
   {
      for( size_t i = 0; i < includes.size( ); i++ )
      {
         string next( includes[ i ] );

         if( next == name )
         {
            found = true;

            break;
         }
         else if( wildcard_match( next, name ) )
         {
            found = true;

            break;
         }
      }
   }

   return found;
}

void insert_name_or_chunks( const string& name, const string& full_name, size_t chunk_size, set< string >& results )
{
   if( chunk_size )
   {
      size_t offset = 0;
      size_t total_bytes = file_size( full_name );

      if( total_bytes <= chunk_size )
         results.insert( name );
      else
      {
         while( total_bytes )
         {
            string next_name( name );

            next_name += ':' + to_string( offset );

            size_t next_chunk = min( chunk_size, total_bytes );

            next_name += '+' + to_string( next_chunk );

            results.insert( next_name );

            offset += chunk_size;
            total_bytes -= next_chunk;
         }
      }
   }
   else
      results.insert( name );
}

string::size_type find_non_escaped_char( const string& s, char ch, string::size_type from = 0, char esc = '\\' )
{
   string::size_type pos = string::npos;

   bool had_escape = false;

   for( string::size_type i = from; i < s.length( ); i++ )
   {
      if( had_escape )
      {
         had_escape = false;
         continue;
      }
      else if( s[ i ] == esc )
         had_escape = true;
      else if( s[ i ] == ch )
      {
         pos = i;

         break;
      }
   }

   return pos;
}

void replace_input_arg_values( string& str, const vector< string >& args, char marker )
{
   string::size_type pos = str.find( marker );

   while( pos != string::npos )
   {
      if( str.size( ) > ( pos + 1 ) )
      {
         if( str[ pos + 1 ] == marker )
            ++pos;
         else if( ( str[ pos + 1 ] >= '0' ) && ( str[ pos + 1 ] <= '9' ) )
         {
            int argnum = str[ pos + 1 ] - '0';

            string argval( args[ argnum ] );

            // NOTE: If the argument has been quoted but the position at which it is being
            // inserted after is also a quote then remove the quotes from the argument.
            if( ( argval.length( ) > 1 )
             && ( argval[ 0 ] == '"' )
             && ( argval[ argval.length( ) - 1 ] == '"' )
             && ( pos > 0 ) && ( str[ pos - 1 ] == '"' ) )
               argval = argval.substr( 1, argval.length( ) - 2 );

            str.erase( pos, 2 );
            str.insert( pos, argval );

            // NOTE: If the argument value is an empty string and the next character
            // is a space then erase this space to ensure the correct command syntax.
            if( argval.empty( ) && ( str[ pos ] == ' ' ) )
               str.erase( pos, 1 );

            pos += argval.length( );
         }
         else if( str[ pos + 1 ] == '*' )
         {
            string all;

            // NOTE: Skips over "args[ 0 ]" as
            // it is expected to be the script
            // name itself (can use "$0 $*" if
            // wanting to include it as well).
            for( int i = 1; i < 10; i++ )
            {
               string argval( args[ i ] );

               if( !argval.empty( ) )
               {
                  if( !all.empty( ) )
                     all += " ";

                  all += argval;
               }
            }

            str.erase( pos, 2 );
            str.insert( pos, all );

            if( all.empty( ) && ( str[ pos ] == ' ' ) ) // see above NOTE
               str.erase( pos, 1 );

            pos += all.length( );
         }
      }

      pos = str.find( marker, pos + 1 );
   }
}

void retain_prior_env_var_value( const string& assign_env_var_name,
 deque< set< string > >& variables_retaining, deque< map< string, string > >& variables_prior_values )
{
   string old_env_var_value( get_environment_variable( assign_env_var_name ) );

   size_t min = variables_retaining.size( );

   if( variables_prior_values.size( ) < min )
      min = variables_prior_values.size( );

   // NOTE: In order to handle "nested" scripts
   // need to keep the old environment variable
   // value at every prior level.
   for( size_t i = 0; i < min; i++ )
   {
      if( !variables_retaining[ i ].count( c_retain_all )
       && !variables_retaining[ i ].count( assign_env_var_name )
       && !variables_prior_values[ i ].count( assign_env_var_name ) )
         variables_prior_values[ i ].insert( make_pair( assign_env_var_name, old_env_var_value ) );
   }
}

class startup_command_functor : public command_functor
{
   public:
   startup_command_functor( command_handler& handler )
    : command_functor( handler )
   {
   }

   void operator ( )( const std::string& command, const parameter_info& parameters );
};

void startup_command_functor::operator ( )( const string& command, const parameter_info& )
{
   if( command == c_cmd_echo )
      handler.add_option( c_cmd_echo );
   else if( command == c_cmd_quiet )
      handler.add_option( c_cmd_quiet );
   else if( command == c_cmd_monitor )
      handler.add_option( c_cmd_monitor );
   else if( command == c_cmd_no_pause )
      handler.add_option( c_cmd_no_pause );
   else if( command == c_cmd_no_prompt )
      handler.add_option( c_cmd_no_prompt );
   else if( command == c_cmd_no_stderr )
      handler.add_option( c_cmd_no_stderr );
   else if( command == c_cmd_no_progress )
      handler.add_option( c_cmd_no_progress );
}

command_functor* startup_command_functor_factory( const string& /*name*/, command_handler& handler )
{
   return new startup_command_functor( handler );
}

bool ansi_console_support( )
{
   bool retval = false;

   if( is_stdout_console( ) )
   {
      string term( get_environment_variable( c_env_var_term ) );

      if( term.find( "xterm" ) == 0 )
         retval = true;
   }

   return retval;
}

struct choice
{
   choice( ) : is_def( false ), lot( 0 ) { }

   char ch;

   size_t lot;

   bool is_def;

   string show;
   string value;
   string output;
};

bool is_choice_input( const string& input )
{
   string::size_type pos = input.find( '[' );

   if( ( pos != string::npos ) && ( input.find( ']', pos + 1 ) != string::npos ) )
      return true;
   else
      return false;
}

void determine_choice( choice& next_choice,
 const vector< choice >& choices, const string& next, bool has_output, size_t lot_num = 0 )
{
   bool found = false;

   char ch = '\0';

   bool has_ansi_support = ansi_console_support( );

   for( size_t i = 0; i < next.length( ); i++ )
   {
      ch = next[ i ];

      // NOTE: Uses an underbar prefix to
      // not assign a selection character
      // (useful for a default which does
      // "nothing").
      if( ( i == 0 ) && ( ch == '_' ) )
         ch = '\0';

      if( !has_output )
         next_choice.output += ch;

      bool okay = true;

      if( ch != '\0' )
      {
         for( size_t j = 0; j < choices.size( ); j++ )
         {
            if( choices[ j ].lot < lot_num )
               continue;

            if( choices[ j ].lot > lot_num )
               break;

            if( ch == choices[ j ].ch )
            {
               okay = false;

               break;
            }
         }
      }

      if( found || !okay )
         next_choice.show += ch;
      else
      {
         found = true;

         next_choice.ch = ch;

         if( !has_ansi_support )
         {
            if( !next_choice.is_def )
               next_choice.show += '(' + string( 1, ch ) + ')';
            else
               next_choice.show += '[' + string( 1, ch ) + ']';
         }
         else
         {
            if( next_choice.is_def )
               next_choice.show += '[';

            if( ch != '\0' )
               next_choice.show += c_ansi_white_bold + string( 1, ch ) + c_ansi_normal;

            if( next_choice.is_def )
               next_choice.show += ']';
         }
      }
   }
}

// Supports single key selection of one of a simple set choices for special input.
//
// If you used the following:
//
// &Continue? [Yes==1|No=] (choose one)
//
// then it will output (assuming non-ANSI):
//
// Continue? [Y]es, (N)o (choose one)
//
// and assuming you keyed in 'y' (or 'Y' or just Enter) then it would replace with:
//
// Continue? Yes
//
// but the actual string returned will be:
//
// Continue=1
//
// (in the above example if 'n' or 'N' was typed then it would return "Continue=")
//
// If instead you used the following:
//
// &Continue? [CONT:Yes==1!YES|No=!NO] (choose one)
//
// then the output after hitting 'y' (or 'Y' or just Enter) would now output "YES"
// with the actual string returned being:
//
// CONT=1
//
// (or would output "NO" with the return string "CONT=" if 'n' or 'N' was pressed)

string get_input_from_choices( const string& input )
{
   string str( input );
   string var;

   string::size_type pos = input.find( '[' );

   if( pos != string::npos )
   {
      string::size_type rpos = input.find( ']', pos + 1 );

      if( rpos != string::npos )
      {
         vector< choice > choices;

         string choice_info( input.substr( pos + 1, rpos - pos - 1 ) );

         str.erase( pos, rpos - pos + 1 );

         string::size_type vpos = choice_info.find( ':' );

         if( vpos != string::npos )
         {
            var = choice_info.substr( 0, vpos );

            choice_info.erase( 0, vpos + 1 );
         }

         size_t lot_num = 0;
         size_t choice_num = 0;

         bool had_default = false;

         // NOTE: For a situation where a lot of choices might be expected
         // (e.g. runtime choice generation) use CIYAM_CHOICE_LOT_LIMIT in
         // order to separate the choices into different "lots" with SPACE
         // being used to switch over to the next (or when is at the final
         // back to the first) lot.
         size_t lot_limit = from_string< size_t >(
          get_environment_variable( c_env_var_ciyam_choice_lot_limit ) );

         bool use_limited = ( lot_limit > 0 );

         while( true )
         {
            string::size_type npos = choice_info.find( '|' );

            string next( choice_info.substr( 0, npos ) );

            choice next_choice;

            bool has_output = false;

            string::size_type opos = next.find( '!' );

            if( opos != string::npos )
            {
               next_choice.output = next.substr( opos + 1 );

               has_output = true;

               next.erase( opos );
            }

            string::size_type epos = next.find( '=' );

            if( ( epos == 0 ) || ( epos == string::npos ) )
               break;

            next_choice.value = next.substr( epos + 1 );

            // NOTE: Each "lot" can have a default.
            if( use_limited && ( choice_num >= lot_limit ) )
               had_default = false;

            if( ( next_choice.value.size( ) >= 1 )
             && ( next_choice.value[ 0 ] == '=' ) )
            {
               if( !had_default )
                  next_choice.is_def = true;

               had_default = true;

               next_choice.value.erase( 0, 1 );
            }

            next.erase( epos );

            char ch = '\0';

            if( use_limited )
            {
               // NOTE: For limited choices
               // will commence a new "lot"
               // after all the options for
               // the current lot are full.
               if( choice_num >= lot_limit )
               {
                  ++lot_num;

                  choice_num = 0;
               }

               next_choice.lot = lot_num;

               if( !next_choice.is_def )
                  ++choice_num;
               else
                  next_choice.ch = '\0';

               determine_choice( next_choice, choices, next, has_output, lot_num );
            }
            else
               determine_choice( next_choice, choices, next, has_output );

            choices.push_back( next_choice );

            if( npos == string::npos )
               break;

            choice_info.erase( 0, npos + 1 );
         }

         choice_info.erase( );

         size_t last_lot = lot_num;

         lot_num = from_string< size_t >( get_environment_variable( c_env_var_ciyam_choice_lot_num ) );

         for( size_t i = 0; i < choices.size( ); i++ )
         {
            if( choices[ i ].lot < lot_num )
               continue;

            if( choices[ i ].lot > lot_num )
               break;

            if( !choice_info.empty( ) )
               choice_info += ", ";

            choice_info += choices[ i ].show;
         }

         string outline( str );

         if( last_lot )
            choice_info += " ...";

         str.insert( pos, choice_info );

         cout << str;

         cout.flush( );

         string value, output;

         bool found = false;

         bool use_default = false;

         // NOTE: If CIYAM_USE_DEFAULT exists and a default choice
         // does exist then will automatically choose that option.
         if( had_default
          && has_environment_variable( c_env_var_ciyam_use_default ) )
            use_default = true;

         size_t default_seconds = 0;

         bool use_default_secs = false;

         if( had_default && !use_default )
         {
            string auto_default_seconds( get_environment_variable( c_env_var_ciyam_default_seconds ) );

            default_seconds = from_string< size_t >( auto_default_seconds );

            use_default_secs = ( default_seconds > 0 );
         }

         while( !found )
         {
            char ch = '\0';

            if( use_default )
               ch = '\n';
            else
            {
               // NOTE: If CIYAM_DEFAULT_SECONDS exists then will
               // automatically default if no choice was provided
               // (invalid choices will simply reduce the counter
               // by one second - if wanting to simply ignore any
               // invalid choices "has_any_key" would require all
               // valid choice characters to be passed to it).
               if( default_seconds )
               {
                  string secs( to_string( default_seconds ) + 's' );

                  cout << secs;

                  cout.flush( );

                  --default_seconds;

                  if( !has_any_key( true, 1000, &ch ) )
                  {
                     if( !default_seconds )
                        use_default = true;
                  }

                  string secs_bs( secs.length( ), '\b' );

                  cout << secs_bs << string( secs.length( ), ' ' ) << secs_bs;

                  cout.flush( );

                  if( ch == '\0' )
                     continue;
               }

               if( ch == '\0' )
                  ch = get_char( );
            }

            // NOTE: If there are more than one
            // lot of limited choices then uses
            // a space to switch between lots.
            if( last_lot && ( ch == ' ' ) )
            {
               if( ++lot_num > last_lot )
                  lot_num = 0;

               if( has_environment_variable( c_env_var_ciyam_choice_lot_num ) )
                  set_environment_variable( c_env_var_ciyam_choice_lot_num, to_string( lot_num ) );

               cout << '\r' << string( str.length( ), ' ' ) << '\r';

               str = outline;

               choice_info.erase( );

               for( size_t i = 0; i < choices.size( ); i++ )
               {
                  if( choices[ i ].lot < lot_num )
                     continue;

                  if( choices[ i ].lot > lot_num )
                     break;

                  if( !choice_info.empty( ) )
                     choice_info += ", ";

                  choice_info += choices[ i ].show;
               }

               choice_info += " ...";

               str.insert( pos, choice_info );

               cout << str;

               cout.flush( );
            }

            // NOTE: If no case sensitive
            // match was found then check
            // again using reversed case.
            for( size_t p = 0; p < 3; p++ )
            {
               if( p == 1 )
               {
                  if( ch == toupper( ch ) )
                     ch = tolower( ch );
                  else
                     ch = toupper( ch );
               }

               // NOTE: If an invaild choice was made but
               // the default should be used according to
               // CIYAM_DEFAULT_SECONDS then do that now.
               if( p == 2 )
               {
                  if( !use_default_secs || default_seconds )
                     break;

                  ch = '\n';
               }

               for( size_t i = 0; i < choices.size( ); i++ )
               {
                  if( choices[ i ].lot < lot_num )
                     continue;

                  if( choices[ i ].lot > lot_num )
                     break;

                  if( ( ch == choices[ i ].ch )
                   || ( ( ch == '\n' ) && choices[ i ].is_def ) )
                  {
                     value = choices[ i ].value;

                     output = choices[ i ].output;

                     found = true;

                     break;
                  }
               }

               if( found )
                  break;
            }
         }

         // NOTE: If 'str' contains ANSI codes then
         // the overwrite size is greater than what
         // is visible and so this requires another
         // CR and the choice prefix before output.
         string overwrite( str.length( ), ' ' );

         cout << '\r' << overwrite
          << '\r' << str.substr( 0, pos ) << output << endl;

         pos = str.find_first_of( "#$%=:?" );

         if( pos == string::npos )
            pos = str.find( ' ' );

         if( pos != string::npos )
         {
            str.erase( pos );

            if( var.empty( ) )
               str += '=';
            else
               var += '=';
         }

         if( !var.empty( ) )
            str = var;

         str += value;
      }
   }

   if( ansi_console_support( )
    && has_environment_variable( c_env_var_ciyam_choice_output_replace ) )
      cout << c_ansi_esc_up_one_line;

   return str;
}

// FISSILE
//
// Functional
// Interpreted
// Simple
// Symbolic
// Integer and
// Lexical
// Evaluator
//
// NOTE: This experimental interpreter is for all "console_command_handler" applications.
// If a command starts with an asterix then it is assumed to in fact be a list of FISSILE
// commands (separated by spaces) which will be executed from left to right. It should be
// noted that numerics are unsigned 64 bit integers that when converted into a string are
// a string of X characters (so the number 6 would become the string "......") unless the
// value is greater than 99 (with the number 100 becoming the string "...[ 100 ]...").
//
// Some simple examples are as follows:
//
// *#=255
// *#16
// *#2
// *#*2
// *#
//
// *$=abc
// *$+def
// *.+
// *$*...
// *.-
// *$
//
// *@hello=$`Hello`world!`
// *!hello
//
// *@hex2dec=$@^x=$@?=#16#_@^x+@?_!^x_@?#10
// *!hex2dec?ffff
//
// *@ror=$@^^x=@?_@^^y=_>^^x,^^y_>^^y,^^x_@?=@^^x_@?
// *@rol=$@^^x=@?_@^^y=_<^^y,^^x_<^^x,^^y_@?=@^^x_@?
// *$=X... @? !ror !ror !ror !rol !rol !rol
//
// *@test=$xxx
// *@test
//
// *@test=$@^test2=$`.__?@?!!__<__!^test2_@?=#100_!^test2_``
// *!test
//
// Use the following to view all current variable values (^ prefixed are temporary):
// **

const char c_fissile_op_none = '\0';
const char c_fissile_base_suffix = '#';

const size_t c_fissile_max_depth = 100;

const size_t c_fissile_trunc_num_length = 100;

constexpr const char* c_fissile_tmp_special_char = "^@s";

constexpr const char* c_fissile_cmds_limit_variable = "*";

constexpr const char* c_fissile_compressed_prefix = "...[ ";
constexpr const char* c_fissile_compressed_suffix = " ]...";

struct fissile_pair
{
   const char* p_key;
   const char* p_data;
}
g_default_fissile_pairs[ ] =
{
   { "#", "10#" },
   { "*", "10000" },
   { "2#0", "" },
   { "2#1", "." },
   { "8#0", "" },
   { "8#1", "." },
   { "8#2", ".." },
   { "8#3", "..." },
   { "8#4", "...." },
   { "8#5", "....." },
   { "8#6", "......" },
   { "8#7", "......." },
   { "10#0", "" },
   { "10#1", "." },
   { "10#2", ".." },
   { "10#3", "..." },
   { "10#4", "...." },
   { "10#5", "....." },
   { "10#6", "......" },
   { "10#7", "......." },
   { "10#8", "........" },
   { "10#9", "........." },
   { "16#0", "" },
   { "16#1", "." },
   { "16#2", ".." },
   { "16#3", "..." },
   { "16#4", "...." },
   { "16#5", "....." },
   { "16#6", "......" },
   { "16#7", "......." },
   { "16#8", "........" },
   { "16#9", "........." },
   { "16#a", ".........." },
   { "16#b", "..........." },
   { "16#c", "............" },
   { "16#d", "............." },
   { "16#e", ".............." },
   { "16#f", "..............." },
};

class fissile_string
{
   friend ostream& operator <<( ostream& os, const fissile_string& fs );

   public:
   fissile_string( ) : len( 0 ), compressed( false ) { }

   fissile_string( const string& str ) : len( 0 ), data( str ), compressed( false ) { }

   fissile_string( uint64_t len ) : len( len ), compressed( true ) { }

   bool is_compressed( ) const { return compressed; }

   char& operator [ ]( uint64_t i )
   {
      if( compressed )
      {
         dummy = i < len ? '.' : '\0';
         return dummy;
      }
      else
         return data[ i ];
   }

   char operator [ ]( uint64_t i ) const
   {
      if( compressed )
         return  i < len ? '.' : '\0';
      else
         return data[ i ];
   }

   fissile_string& operator +=( const string& s )
   {
      fissile_string rhs( s );

      compress_if_possible( );
      rhs.compress_if_possible( );

      if( is_compressed( ) && rhs.is_compressed( ) )
         append( rhs.length( ) );
      else
      {
         uncompress( );
         data += s;
      }

      return *this;
   }

   void erase( uint64_t f = 0, uint64_t l = 0 )
   {
      if( f == 0 && l == 0 )
      {
         if( compressed )
            len = 0;
         else
            data.erase( );
      }
      else
      {
         if( compressed )
         {
            if( f < len )
            {
               if( l && l >= len )
                  len = 0;
               else
                  len = l ? len - l : len - f;
            }
         }
         else
         {
            if( l == 0 )
               data.erase( f );
            else
               data.erase( f, l );
         }
      }
   }

   uint64_t length( ) const
   {
      return compressed ? len : data.length( );
   }

   bool empty( ) const
   {
      return compressed ? len == 0 : data.empty( );
   }

   string substr( uint64_t i, uint64_t l = 0 ) const
   {
      if( compressed )
      {
         if( ( i >= len ) || ( l && ( l + i >= len ) ) )
            return string( );

         uint64_t slen = ( l ? l : len - i );

         if( slen < c_fissile_trunc_num_length )
            return string( slen, '.' );
         else
            return string( c_fissile_compressed_prefix + to_string( slen ) + c_fissile_compressed_suffix );
      }
      else
         return l ? data.substr( i, l ) : data.substr( i );
   }

   operator string( ) const
   {
      if( compressed )
      {
         if( len < c_fissile_trunc_num_length )
            return string( len, '.' );
         else
            return string( c_fissile_compressed_prefix + to_string( len ) + c_fissile_compressed_suffix );
      }
      else
         return data;
   }

   fissile_string& append( uint64_t amt )
   {
      if( compressed )
         len += amt;
      else
         data += string( amt, '.' );

      return *this;
   }

   fissile_string& remove( uint64_t amt )
   {
      if( compressed )
         len -= amt;
      else
         data = data.substr( 0, data.length( ) - amt );

      return *this;
   }

   fissile_string& expand( uint64_t amt )
   {
      if( compressed )
         len *= amt;
      else if( data.length( ) )
         data += string( data.length( ) * amt, '.' );

      return *this;
   }

   fissile_string& shrink( uint64_t amt )
   {
      if( compressed )
         len /= amt;
      else if( data.length( ) )
         data = data.substr( 0, data.length( ) / amt );

      return *this;
   }

   void uncompress( )
   {
      if( compressed )
      {
         compressed = false;

         if( len < c_fissile_trunc_num_length )
            data = string( len, '.' );
         else
            data = string( c_fissile_compressed_prefix + to_string( len ) + c_fissile_compressed_suffix );
      }
   }

   void compress_if_possible( )
   {
      if( !compressed )
      {
         bool can_compress = true;

         string::size_type ppos = data.find( c_fissile_compressed_prefix );

         if( ppos != string::npos )
         {
            string::size_type spos = data.rfind( c_fissile_compressed_suffix );

            if( spos == ( data.length( ) - CONST_LENGTH( c_fissile_compressed_suffix ) ) )
            {
               len = atoi( data.substr( CONST_LENGTH( c_fissile_compressed_prefix ),
                data.length( ) - CONST_LENGTH( c_fissile_compressed_prefix ) - CONST_LENGTH( c_fissile_compressed_suffix ) ).c_str( ) );

               compressed = true;
               data.erase( );

               can_compress = false;
            }
         }

         if( can_compress )
         {
            for( uint64_t i = 0; i < data.length( ); i++ )
            {
               if( data[ i ] != '.' )
               {
                  can_compress = false;

                  break;
               }
            }

            if( can_compress )
            {
               len = data.length( );

               compressed = true;
               data.erase( );
            }
         }
      }
   }

   private:
   char dummy;
   uint64_t len;

   string data;

   bool compressed;
};

ostream& operator <<( ostream& os, const fissile_string& fs )
{
   if( fs.compressed )
   {
      if( fs.len >= c_fissile_trunc_num_length )
         os << c_fissile_compressed_prefix << fs.len << c_fissile_compressed_suffix;
      else
      {
         for( uint64_t i = 0; i < fs.len; i++ )
            os << fs[ i ];
      }
   }
   else
      os << fs.data;

   return os;
}

string replace_char_with_spaces( const string& str, char ch = '_', bool double_as_single = true )
{
   string rs;

   for( size_t i = 0; i < str.size( ); i++ )
   {
      if( str[ i ] == ch )
      {
         if( double_as_single && ( i < str.size( ) - 1 ) && ( str[ i + 1 ] == ch ) )
            rs += str[ ++i ];
         else
            rs += ' ';
      }
      else
         rs += str[ i ];
   }

   // NOTE: If the last character is a space then instead treat it as a carriage return.
   if( !rs.empty( ) && rs[ rs.length( ) - 1 ] == ' ' )
      rs[ rs.length( ) - 1 ] = '\n';

   return rs;
}

void split_into_fissile_cmds( const string& next, deque< string >& cmds, bool add_marker = false )
{
   string::size_type start = 0;

   deque< string > temp_cmds;

   if( !next.empty( ) )
   {
      while( true )
      {
         string::size_type pos = next.find( ' ', start );

         temp_cmds.push_back( next.substr( start, pos - start ) );

         if( pos == string::npos )
            break;

         start = pos + 1;
      }

      if( add_marker && !temp_cmds.empty( ) )
         cmds.push_front( "@" );

      while( !temp_cmds.empty( ) )
      {
         cmds.push_front( temp_cmds.back( ) );
         temp_cmds.pop_back( );
      }
   }
}

string::size_type find_item_in_set( const string& item,
 const string& item_set, size_t* p_len = 0, char sep = ',' )
{
   string::size_type pos = string::npos;

   if( p_len )
      *p_len = item.length( );

   if( item.length( ) == item_set.length( ) )
      pos = item_set.find( item );
   else if( item.length( ) < item_set.length( ) )
   {
      pos = item_set.find( item + ',' );

      if( pos == 0 )
      {
         if( p_len )
            ++( *p_len );
      }
      else
      {
         pos = item_set.find( ',' + item + ',' );

         if( pos != string::npos )
         {
            if( p_len )
               ++( *p_len );
         }
         else
         {
            pos = item_set.rfind( ',' + item );

            if( pos == ( item_set.length( ) - item.length( ) - 1 ) )
            {
               if( p_len )
                  ++( *p_len );
            }
         }
      }
   }

   return pos;
}

bool compare_fissile_values( char op, const fissile_string& lhs, const fissile_string& rhs )
{
   bool rc = true;

   if( op == '=' )
   {
      if( lhs.length( ) != rhs.length( ) )
         rc = false;
      else
      {
         if( !lhs.is_compressed( ) || !rhs.is_compressed( ) )
         {
            for( size_t i = 0; i < lhs.length( ); i++ )
            {
               if( lhs[ i ] != rhs[ i ] && rhs[ i ] != '.' )
               {
                  rc = false;

                  break;
               }
            }
         }
      }
   }
   else if( op == '<' )
   {
      if( lhs.length( ) > rhs.length( ) )
         rc = false;
      else if( lhs.length( ) == rhs.length( ) )
      {
         rc = false;

         if( !lhs.is_compressed( ) || !rhs.is_compressed( ) )
         {
            for( size_t i = 0; i < lhs.length( ); i++ )
            {
               if( ( lhs[ i ] < rhs[ i ] ) && ( rhs[ i ] != '.' ) )
               {
                  rc = true;

                  break;
               }
            }
         }
      }
   }
   else if( op == '>' )
   {
      if( lhs.length( ) < rhs.length( ) )
         rc = false;
      else if( lhs.length( ) == rhs.length( ) )
      {
         rc = false;

         if( !lhs.is_compressed( ) || !rhs.is_compressed( ) )
         {
            for( size_t i = 0; i < lhs.length( ); i++ )
            {
               if( ( lhs[ i ] > rhs[ i ] ) && ( rhs[ i ] != '.' ) )
               {
                  rc = true;

                  break;
               }
            }
         }
      }
   }
   else if( op == '?' )
   {
      if( !rhs.length( ) || !lhs.length( ) )
         rc = false;
      else if( find_item_in_set( lhs, rhs ) == string::npos )
         rc = false;
   }

   return rc;
}

string get_fissile_value_as_cmds( const map< string, fissile_string >& fissile_values, const string& name )
{
   string cmds;

   if( fissile_values.count( name ) )
      cmds = replace_char_with_spaces( fissile_values.find( name )->second );

   return cmds;
}

string replace_variable_names_with_fissile_values( const map< string, fissile_string >& fissile_values, const string& str )
{
   string rs( str );

   string::size_type start = 0;

   while( true )
   {
      string::size_type pos = rs.find( '@', start );

      if( pos == string::npos )
         break;

      string::size_type rpos = rs.find( ' ', pos + 1 );

      string var_name;

      if( rpos == string::npos )
         var_name = rs.substr( pos + 1 );
      else
         var_name = rs.substr( pos + 1, rpos - pos - 1 );

      if( fissile_values.count( var_name ) )
      {
         rs.erase( pos, rpos - pos );
         rs.insert( pos, fissile_values.find( var_name )->second );

         pos = start + fissile_values.find( var_name )->second.length( );
      }

      start = pos + 1;
   }

   return rs;
}

string append_to_fissile_str(
 const map< string, fissile_string >& fissile_values,
 const string& str, size_t length_to_append, const string& rhs, bool use_special_character )
{
   string new_str( str );

   size_t old_first = 0;
   size_t old_length = str.length( );

   size_t lpos = 0;
   size_t rpos = 0;

   char special = '.';

   if( fissile_values.count( c_fissile_tmp_special_char ) )
   {
      string tmp_val( fissile_values.find( c_fissile_tmp_special_char )->second );

      if( tmp_val.empty( ) )
         special = '\0';
      else
         special = tmp_val[ 0 ];
   }
   else if( !use_special_character )
      special = '\0';

   while( length_to_append-- )
   {
      char ch = '.';

      if( !rhs.empty( ) )
      {
         if( rpos >= rhs.length( ) )
            rpos = 0;

         ch = rhs[ rpos++ ];
      }

      if( ( ch == special ) && old_length )
      {
         if( lpos >= old_length )
            lpos = 0;

         ch = str[ lpos++ ];
      }

      new_str += ch;
   }

   return new_str;
}

string expand_fissile_string(
 const map< string, fissile_string >& fissile_values,
 const string& str, const string& rhs, bool use_special_character )
{
   string new_str;

   char special = '.';

   if( fissile_values.count( c_fissile_tmp_special_char ) )
   {
      string tmp_val( fissile_values.find( c_fissile_tmp_special_char )->second );

      if( tmp_val.empty( ) )
         special = '\0';
      else
         special = tmp_val[ 0 ];
   }
   else if( !use_special_character )
      special = '\0';

   for( size_t i = 0; i < rhs.size( ); i++ )
   {
      if( rhs[ i ] == special )
         new_str += str;
      else
         new_str += string( str.length( ), rhs[ i ] );
   }

   return new_str;
}

size_t total_in_fissile_range(
 const map< string, fissile_string >& fissile_values,
 const string& type, vector< string >* p_symbols = 0 )
{
   map< string, fissile_string >::const_iterator ci = fissile_values.lower_bound( type );

   size_t total = 0;

   while( true )
   {
      ++total;

      if( p_symbols )
         p_symbols->push_back( ci->first.substr( type.length( ) ) );

      if( ++ci == fissile_values.end( )
       || ci->first.length( ) <= type.length( )
       || ci->first.substr( 0, type.length( ) ) != type )
         break;
   }

   return total;
}

string get_fissile_numeric(
 const map< string, fissile_string >& fissile_values, const string& type, const fissile_string& num )
{
   string str;

   deque< string > digits;
   vector< string > symbols;

   const map< string, fissile_string >::const_iterator ci = fissile_values.lower_bound( type );

   if( ci == fissile_values.end( ) )
      throw runtime_error( "fissile pattern type '" + type + "' not found" );

   uint64_t remaining_length( num.length( ) );

   size_t total = total_in_fissile_range( fissile_values, type, &symbols );

   if( remaining_length == 0 || symbols.size( ) == 1 )
      str = symbols[ 0 ];
   else
   {
      while( remaining_length )
      {
         digits.push_front( symbols[ remaining_length % total ] );

         if( remaining_length < total )
            remaining_length = 0;
         else if( remaining_length == total )
         {
            remaining_length = 0;
            digits.push_front( symbols[ 1 ] );
         }
         else
            remaining_length /= total;
      }
   }

   for( size_t j = 0; j < digits.size( ); j++ )
      str += digits[ j ];

   return str;
}

fissile_string handle_string_fissile_op(
 const map< string, fissile_string >& fissile_values,
 char op, const fissile_string& val, const fissile_string& src, bool use_special_character )
{
   fissile_string str( src ), next( val );

   if( op == '=' )
      str = next;
   else if( op == '+' )
   {
      if( str.is_compressed( ) && next.is_compressed( ) )
         str.append( next.length( ) );
      else
         str = append_to_fissile_str( fissile_values, str, next.length( ), next, use_special_character );
   }
   else if( op == '-' )
   {
      if( str.is_compressed( ) && next.is_compressed( ) )
         str.remove( next.length( ) );
      else
      {
         if( next.length( ) >= str.length( ) )
            str.erase( );
         else
            str = str.substr( 0, str.length( ) - next.length( ) );
      }
   }
   else if( op == '*' || op == '/' )
   {
      if( op == '*' )
      {
         if( next.empty( ) )
            str.erase( );
         else
         {
            if( str.is_compressed( ) && next.is_compressed( ) )
               str.expand( next.length( ) );
            else
               str = expand_fissile_string( fissile_values, str, next, use_special_character );
         }
      }
      else
      {
         if( !next.length( ) )
         {
            if( str.is_compressed( ) && next.is_compressed( ) )
               throw runtime_error( "attempt to divide by zero" );
            else
               throw runtime_error( "cannot shrink without fissile value" );
         }
         else
         {
            if( str.length( ) )
            {
               if( str.is_compressed( ) && next.is_compressed( ) )
                  str.shrink( next.length( ) );
               else
                  str = str.substr( 0, str.length( ) / next.length( ) );
            }
         }
      }
   }

   return str;
}

fissile_string handle_numeric_fissile_op(
 const map< string, fissile_string >& fissile_values, char op,
 const string& val, const string& default_base, fissile_string& src, bool use_special_character )
{
   string str, next( val );

   bool append = false;
   bool expand = false;
   bool remove = false;
   bool shrink = false;

   if( op == '=' )
   {
      src.erase( );
      append = true;
   }
   else if( op == '+' )
      append = true;
   else if( op == '*' )
      expand = true;
   else if( op == '-' )
      remove = true;
   else if( op == '/' )
      shrink = true;
   else if( op != c_fissile_op_none )
      throw runtime_error( "invalid numeric fissile op" );

   string::size_type tpos = next.find( '#' );

   if( ( tpos == string::npos ) && ( op == c_fissile_op_none ) )
   {
      if( !next.empty( ) )
         next += '#';
      else
         next = default_base;
   }
   else
   {
      if( tpos == ( next.length( ) - 1 ) )
      {
         next.erase( tpos );
         tpos = string::npos;
      }

      if( tpos == string::npos )
         next = default_base + next;
   }

   tpos = next.find( '#' );

   if( tpos == string::npos )
      throw runtime_error( "did not find fissile numeric type prefix" );

   string type( next.substr( 0, tpos + 1 ) );

   next.erase( 0, tpos + 1 );

   if( next.empty( ) )
      str = get_fissile_numeric( fissile_values, type, src );
   else
   {
      size_t total = total_in_fissile_range( fissile_values, type );

      fissile_string old_src( src );
      old_src.compress_if_possible( );

      src.erase( );

      for( size_t j = 0; j < next.size( ); j++ )
      {
         if( !src.empty( ) )
         {
            size_t length = src.length( );

            if( src.is_compressed( ) )
               src.expand( total );
            else
            {
               src.erase( );

               for( size_t k = 0; k < length; k++ )
                  src += string( total, '.' );
            }
         }

         const map< string, fissile_string >::const_iterator ci = fissile_values.find( type + next[ j ] );

         if( ci != fissile_values.end( ) && !ci->second.empty( ) )
            src += ci->second;
      }

      if( append )
      {
         if( old_src.is_compressed( ) )
            src = old_src.append( src.length( ) );
         else
            src = append_to_fissile_str( fissile_values, old_src, src.length( ), "", use_special_character );
      }
      else if( remove )
      {
         if( old_src.length( ) <= src.length( ) )
            src.erase( );
         else
         {
            if( old_src.is_compressed( ) )
               src = old_src.remove( src.length( ) );
            else
               src = old_src.substr( 0, old_src.length( ) - src.length( ) );
         }
      }
      else if( expand )
      {
         if( old_src.is_compressed( ) )
            src = old_src.expand( src.length( ) );
         else
            src = expand_fissile_string( fissile_values, old_src, src, use_special_character );
      }
      else if( shrink )
      {
         if( !src.length( ) )
            throw runtime_error( "attempt to divide by zero" );
         else if( old_src.length( ) )
         {
            if( old_src.is_compressed( ) )
               src = old_src.shrink( src.length( ) );
            else
               src = old_src.substr( 0, old_src.length( ) / src.length( ) );
         }
      }

      str = get_fissile_numeric( fissile_values, type, src );
   }

   return str;
}

string get_fissile_name( const map< string, fissile_string >& fissile_values, const string& name )
{
   string var_name( name );

   size_t depth = 0, max_depth = c_fissile_max_depth;

   while( true )
   {
      if( var_name.empty( ) || ( var_name == "?" ) || ( var_name == "!" ) )
         break;

      if( !fissile_values.count( var_name ) )
         throw runtime_error( "unknown fissile variable name '" + var_name + "'" );

      string new_name( fissile_values.find( var_name )->second );

      if( !new_name.empty( ) && ( new_name[ 0 ] == '@' ) )
         var_name = new_name.substr( 1 );
      else
         break;

      if( ++depth > max_depth )
         throw runtime_error( "maximum fissile indirection depth reached for: " + name );
   }

   return var_name;
}

fissile_string get_fissile_value(
 const map< string, fissile_string >& fissile_values, const string& var_name,
 fissile_string& data, const fissile_string& last_fissile_output, bool must_exist = true )
{
   fissile_string value;

   if( var_name == "?" )
      value = data;
   else if( var_name == "!" )
      value = last_fissile_output;
   else if( fissile_values.count( var_name ) && !fissile_values.find( var_name )->second.empty( ) )
      value = fissile_values.find( var_name )->second;
   else if( must_exist && !fissile_values.count( var_name ) )
      throw runtime_error( "unknown fissile variable name '" + var_name + "'" );

   size_t depth = 0, max_depth = c_fissile_max_depth;

   string items, remainder;

   while( true )
   {
      if( !value.empty( ) && ( value[ 0 ] == '@' ) )
      {
         string next_var( value.substr( 1 ) );

         string::size_type pos = next_var.find( "," );

         if( pos != string::npos )
         {
            remainder = next_var.substr( pos );
            next_var.erase( pos );
         }

         if( next_var == "?" )
            value = data;
         else if( next_var == "!" )
            value = last_fissile_output;
         else if( fissile_values.count( next_var ) )
            value = fissile_values.find( next_var )->second;
         else
         {
            if( !must_exist )
            {
               value.erase( );

               break;
            }
            else
               throw runtime_error( "unknown fissile variable name '" + next_var + "'" );
         }

         value += remainder;

         remainder.erase( );
      }
      else
      {
         if( !remainder.empty( ) )
         {
            value += remainder;

            remainder.erase( );
         }

         if( value.is_compressed( ) )
            break;

         string::size_type pos = string( value ).find( ",@" );

         if( pos == string::npos )
            break;
         else
         {
            if( pos != 0 )
            {
               if( !items.empty( ) )
                  items += ',';

               items += value.substr( 0, pos );
            }

            value.erase( 0, pos + 1 );
         }
      }

      if( ++depth > max_depth )
         throw runtime_error( "maximum fissile indirection depth reached for: " + ( string )value );
   }

   if( !items.empty( ) )
   {
      if( value.empty( ) )
         value = items;
      else
         value = items + ',' + ( string )value;
   }

   return value;
}

void process_fissile_commands(
 ostream& outs, bool interactive,
 const string& input, fissile_string& fissile_data,
 string& last_fissile_line, fissile_string& last_fissile_output,
 map< string, fissile_string >& fissile_values, bool& use_special_fissile_character )
{
   string next_fissile_line( input );

   bool has_output = false;

   size_t cmds_allowed = 0;

   deque< string > cmds;

   split_into_fissile_cmds( next_fissile_line, cmds );

   if( fissile_values.count( c_fissile_cmds_limit_variable ) )
      cmds_allowed = atoi( ( ( string )fissile_values[ c_fissile_cmds_limit_variable ] ).c_str( ) );

   while( !cmds.empty( ) )
   {
      string next( cmds.front( ) );

      bool is_last_command = ( cmds.size( ) == 1 );

      cmds.pop_front( );

      string default_base( 1, c_fissile_base_suffix );

      if( fissile_values.find( default_base ) != fissile_values.end( ) )
         default_base = fissile_values[ default_base ];

      if( isalpha( next[ 0 ] ) )
      {
         if( fissile_values.count( next ) )
            next = fissile_values[ next ];
      }

      if( next[ 0 ] == '?' )
      {
         string check_value, final_execute;

         fissile_string final_output;

         if( next.size( ) > 1 )
         {
            char op = '\0';

            if( ( next[ 1 ] == '=' ) || ( next[ 1 ] == '<' )
             || ( next[ 1 ] == '>' ) || ( next[ 1 ] == '?' ) )
            {
               op = next[ 1 ];
               next.erase( 1, 1 );
            }

            string::size_type pos = next.find_first_of( "!`", 2 );

            if( pos != string::npos )
            {
               final_execute = next.substr( pos );
               next.erase( pos );

               if( final_execute.size( ) > 1
                && ( final_execute[ 0 ] == '!' ) && ( final_execute[ 1 ] != '!' )
                && ( final_execute[ 1 ] != '?' ) && !isalpha( final_execute[ 1 ] ) )
                  final_execute.erase( 0, 1 );
            }

            string check_var( next.substr( 1 ) );

            // NOTE: The check variable can optionally be prefixed with @ so
            // that checking a special variable is not ambiguous with either
            // a ?? or !! or ?! command (therefore use ?@?!! to test data is
            // not empty or if it is then continue from the previous line).
            //
            // FUTURE: Perhaps such a prefix should be required in order for
            // literals to be used in place of variables.
            if( !check_var.empty( ) && ( check_var[ 0 ] == '@' ) )
               check_var.erase( 0, 1 );

            if( op != '\0' )
            {
               pos = check_var.find( ',' );

               if( pos == string::npos )
               {
                  check_value = compare_fissile_values( op,
                   fissile_data, get_fissile_value( fissile_values,
                   check_var, fissile_data, last_fissile_output, false ) ) ? "1" : "";
               }
               else
               {
                  string lhs_var( check_var.substr( 0, pos ) );
                  string rhs_var( check_var.substr( pos + 1 ) );

                  check_value = compare_fissile_values( op,
                   get_fissile_value( fissile_values, lhs_var, fissile_data, last_fissile_output ),
                   get_fissile_value( fissile_values, rhs_var, fissile_data, last_fissile_output, false ) ) ? "1" : "";
               }
            }
            else
               check_value = get_fissile_value( fissile_values,
                check_var, fissile_data, last_fissile_output, false );
         }
         else
            final_output = fissile_data;

         if( check_value.empty( ) )
         {
            if( ( final_execute.length( ) >= 2 ) && ( final_execute.substr( 0, 2 ) == "!!" ) )
            {
               while( !cmds.empty( ) )
               {
                  if( cmds.front( ) == "@" )
                     break;

                  cmds.pop_front( );
               }

               if( final_execute.size( ) > 2 )
                  final_execute.erase( 0, 1 );
               else
                  final_execute.clear( );
            }
            else
               cmds.clear( );

            if( !final_output.empty( ) )
            {
               last_fissile_output = final_output;

               if( !final_output.is_compressed( ) )
                  outs << final_output;
               else
                  outs << get_fissile_numeric( fissile_values, default_base, final_output );

               if( interactive )
                  outs << endl;

               has_output = true;
            }
            else if( !final_execute.empty( ) )
               cmds.push_front( final_execute );
         }
      }
      else if( next[ 0 ] == '~' )
      {
         if( next.size( ) > 1 )
         {
            if( next.substr( 1 ) == "*" )
               fissile_values.clear( );
            else if( next[ next.length( ) - 1 ] == '*' )
            {
               next.erase( next.length( ) - 1 );

               string pat( next.substr( 1 ) );

               while( true )
               {
                  if( fissile_values.lower_bound( pat ) == fissile_values.end( ) )
                     break;

                  if( fissile_values.lower_bound( pat )->first.length( ) < pat.length( )
                   || fissile_values.lower_bound( pat )->first.substr( 0, pat.length( ) ) != pat )
                     break;

                  fissile_values.erase( fissile_values.lower_bound( pat ) );
               }
            }
            else if( fissile_values.count( next.substr( 1 ) ) )
               fissile_values.erase( next.substr( 1 ) );
         }
      }
      else if( next[ 0 ] == '!' )
      {
         // NOTE: Command execution can be done in a few ways:
         // !              reprocess the last line of commands
         // !?             process "fissile_data" as a set of commands
         // !<name>        process fissile value <name> as a set of commands
         // !?<name>       optionally process fissile <name> as a set of commands
         // !<name>?<lit>  process <name> as a set of commands after setting "fissile_data" to <lit>
         // !?<name>?<lit> optionally process <name> as a set of commands after setting "fissile_data" to <lit>
         if( next.size( ) > 1 )
         {
            if( next == "!?" )
               split_into_fissile_cmds( fissile_data, cmds, true );
            else
            {
               bool optional = false;

               if( ( next.size( ) > 2 ) && ( next[ 1 ] == '?' ) )
               {
                  optional = true;
                  next.erase( 1, 1 );
               }

               fissile_string new_data( fissile_data );

               string::size_type pos = next.find( '?' );

               if( pos != string::npos )
               {
                  new_data = next.substr( pos + 1 );
                  next.erase( pos );
               }

               if( fissile_values.count( next.substr( 1 ) ) )
               {
                  fissile_data = new_data;

                  split_into_fissile_cmds(
                   get_fissile_value_as_cmds( fissile_values, next.substr( 1 ) ), cmds, true );
               }
               else if( !optional )
                  throw runtime_error( "cannot execute unknown fissile variable: " + next.substr( 1 ) );
            }
         }
         else if( !last_fissile_line.empty( ) )
            split_into_fissile_cmds( last_fissile_line, cmds );
      }
      else if( next[ 0 ] == '`' )
      {
         if( next.size( ) > 1 )
         {
            if( ( next.size( ) == 2 ) && ( next[ 1 ] == next[ 0 ] ) )
               outs << '\n';
            else
               outs << replace_variable_names_with_fissile_values(
                fissile_values, replace_char_with_spaces( next.substr( 1 ), '`' ) );

            has_output = true;
         }
      }
      else if( next[ 0 ] == '*' )
      {
         bool matching_prefix_only = false;

         if( ( next.length( ) > 2 ) && ( next[ next.length( ) - 1 ] == '*' ) )
         {
            matching_prefix_only = true;
            next.erase( next.length( ) - 1 );
         }

         for( map< string, fissile_string >::iterator i = !matching_prefix_only
          ? fissile_values.begin( ) : fissile_values.lower_bound( next.substr( 1 ) ); i != fissile_values.end( ); ++i )
         {
            if( matching_prefix_only && i->first.find( next.substr( 1 ) ) != 0 )
               break;

            outs << i->first;

            if( i->second.is_compressed( ) )
               outs << " (compressed) "
                << get_fissile_numeric( fissile_values, default_base, i->second ) << '\n';
            else
               outs << " (raw string) " << i->second << '\n';

            has_output = true;
         }
      }
      else if( ( next.length( ) > 2 ) && ( next.substr( 0, 2 ) == "*=" ) )
         fissile_values[ c_fissile_cmds_limit_variable ] = next.substr( 2 );
      else if( next == "--" )
      {
         if( fissile_data.is_compressed( ) )
            fissile_data.remove( 1 );
         else
         {
            for( size_t i = 0; i < fissile_data.length( ); i++ )
               --fissile_data[ i ];
         }
      }
      else if( ( next.length( ) > 2 ) && ( next.substr( 0, 2 ) == "--" ) )
      {
         next.erase( 0, 2 );

         string::size_type pos = next.find( ',' );

         string lhs_var( get_fissile_name( fissile_values, next.substr( 0, pos ) ) );
         string item_set( get_fissile_value( fissile_values, lhs_var, fissile_data, last_fissile_output ) );

         string item;

         if( pos == string::npos )
            item = fissile_data;
         else
            item = get_fissile_value( fissile_values, next.substr( pos + 1 ), fissile_data, last_fissile_output );

         if( !item_set.empty( ) )
         {
            size_t len;
            pos = find_item_in_set( item, item_set, &len );

            if( pos != string::npos )
            {
               item_set.erase( pos, len );

               if( lhs_var == "?" )
                  fissile_data = item_set;
               else if( lhs_var == "!" )
                  last_fissile_output = item_set;
               else
                  fissile_values[ lhs_var ] = item_set;
            }
         }
      }
      else if( next == "++" )
      {
         if( fissile_data.is_compressed( ) )
            fissile_data.append( 1 );
         else
         {
            for( size_t i = 0; i < fissile_data.length( ); i++ )
               ++fissile_data[ i ];
         }
      }
      else if( ( next.length( ) > 2 ) && ( next.substr( 0, 2 ) == "++" ) )
      {
         next.erase( 0, 2 );

         string::size_type pos = next.find( ',' );

         string lhs_var( get_fissile_name( fissile_values, next.substr( 0, pos ) ) );
         string item_set( get_fissile_value( fissile_values, lhs_var, fissile_data, last_fissile_output ) );

         string item;

         if( pos == string::npos )
            item = fissile_data;
         else
            item = get_fissile_value( fissile_values, next.substr( pos + 1 ), fissile_data, last_fissile_output );

         if( !item.empty( ) )
         {
            if( !item_set.empty( ) )
               item_set += ',';
            item_set += item;

            if( lhs_var == "?" )
               fissile_data = item_set;
            else if( lhs_var == "!" )
               last_fissile_output = item_set;
            else
               fissile_values[ lhs_var ] = item_set;
         }
      }
      else if( ( next[ 0 ] == '<' ) || ( next[ 0 ] == '>' ) )
      {
         char separator = ',';

         bool is_item = false;
         bool is_right = false;

         if( next[ 0 ] == '>' )
            is_right = true;

         if( ( next.size( ) > 1 ) && ( next[ 0 ] == next[ 1 ] ) )
         {
            is_item = true;

            next.erase( 0, 2 );

            if( !next.empty( ) && !isalnum( next[ next.length( ) - 1 ] ) )
            {
               separator = next[ next.length( ) - 1 ];

               next.erase( next.length( ) - 1 );

               if( separator == '`' )
                  separator = ' ';
            }
         }
         else
            next.erase( 0, 1 );

         string str_separator( 1, separator );

         if( next.empty( ) )
         {
            if( is_right && !fissile_data.empty( ) )
            {
               if( !is_item )
                  fissile_data.erase( fissile_data.length( ) - 1 );
               else
               {
                  string::size_type pos = string( fissile_data ).rfind( separator );

                  if( pos == string::npos )
                     fissile_data.erase( );
                  else
                     fissile_data.erase( pos );
               }
            }
            else if( !is_right && !fissile_data.empty( ) )
            {
               if( !is_item )
                  fissile_data.erase( 0, 1 );
               else
               {
                  string::size_type pos = string( fissile_data ).find( separator );

                  if( pos == string::npos )
                     fissile_data.erase( );
                  else
                     fissile_data.erase( 0, pos + 1 );
               }
            }

            if( !fissile_data.empty( ) && is_last_command )
            {
               last_fissile_output = fissile_data;

               outs << fissile_data;

               if( interactive )
                  outs << endl;

               has_output = true;
            }
         }
         else
         {
            string::size_type pos = next.find( separator );

            string lhs( next.substr( 0, pos ) );
            string rhs( pos == string::npos ? string( ) : next.substr( pos + 1 ) );

            if( fissile_values.count( lhs ) && ( rhs.empty( ) || fissile_values.count( rhs ) ) )
            {
               string lhs_value( get_fissile_value( fissile_values, lhs, fissile_data, last_fissile_output ) );

               string rhs_value( rhs.empty( ) ? fissile_data
                : get_fissile_value( fissile_values, rhs, fissile_data, last_fissile_output ) );

               if( is_right )
               {
                  if( !lhs_value.empty( ) )
                  {
                     if( !is_item )
                     {
                        rhs_value = lhs_value[ lhs_value.size( ) - 1 ] + rhs_value;
                        lhs_value.erase( lhs_value.size( ) - 1 );
                     }
                     else
                     {
                        string::size_type pos = lhs_value.rfind( separator );
                        if( pos == string::npos )
                        {
                           rhs_value = lhs_value
                            + ( rhs_value.empty( ) ? "" : str_separator ) + rhs_value;

                           lhs_value.erase( );
                        }
                        else
                        {
                           rhs_value = lhs_value.substr( pos + 1 )
                            + ( rhs_value.empty( ) ? "" : str_separator ) + rhs_value;

                           lhs_value.erase( pos );
                        }
                     }

                     fissile_values[ lhs ] = lhs_value;

                     if( rhs.empty( ) )
                        fissile_data = rhs_value;
                     else
                        fissile_values[ rhs ] = rhs_value;
                  }
               }
               else
               {
                  if( !rhs_value.empty( ) )
                  {
                     if( !is_item )
                     {
                        lhs_value += rhs_value[ 0 ];
                        rhs_value.erase( 0, 1 );
                     }
                     else
                     {
                        string::size_type pos = rhs_value.find( separator );

                        if( !lhs_value.empty( ) )
                           lhs_value += separator;

                        lhs_value += rhs_value.substr( 0, pos );

                        if( pos == string::npos )
                           rhs_value.erase( );
                        else
                           rhs_value.erase( 0, pos + 1 );
                     }

                     fissile_values[ lhs ] = lhs_value;

                     if( rhs.empty( ) )
                        fissile_data = rhs_value;
                     else
                        fissile_values[ rhs ] = rhs_value;
                  }
               }
            }
         }
      }
      else if( next[ 0 ] == '#' )
      {
         next.erase( 0, 1 );

         char op;
         if( next.empty( ) || isdigit( next[ 0 ] ) )
            op = c_fissile_op_none;
         else
         {
            op = next[ 0 ];
            next.erase( 0, 1 );
         }

         fissile_string new_data( fissile_data );

         fissile_string output( handle_numeric_fissile_op(
          fissile_values, op, next, default_base, new_data, use_special_fissile_character ) );

         if( op != c_fissile_op_none )
            fissile_data = new_data;
         else if( !output.empty( ) && is_last_command )
         {
            last_fissile_output = output;

            outs << output;

            if( interactive )
               outs << endl;

            has_output = true;
         }
      }
      else if( next[ 0 ] == '$' )
      {
         next.erase( 0, 1 );

         if( !next.empty( ) )
            fissile_data = handle_string_fissile_op( fissile_values,
             next[ 0 ], next.substr( 1 ), fissile_data, use_special_fissile_character );
         else if( !fissile_data.empty( ) && is_last_command )
         {
            last_fissile_output = fissile_data;

            outs << fissile_data;

            if( interactive )
               outs << endl;

            has_output = true;
         }
      }
      else if( next[ 0 ] == '@' )
      {
         next.erase( 0, 1 );

         string::size_type pos = next.find_first_of( "=+-*/#$%" );

         string dest_var( next.substr( 0, pos ) );

         if( pos == string::npos )
         {
            if( !next.empty( ) )
            {
               fissile_string value(
                get_fissile_value( fissile_values, dest_var, fissile_data, last_fissile_output ) );

               if( !value.empty( ) )
               {
                  last_fissile_output = value;

                  if( !value.is_compressed( ) )
                     outs << value;
                  else
                     outs << get_fissile_numeric( fissile_values, default_base, value );

                  if( interactive )
                     outs << endl;

                  has_output = true;
               }
            }
            else if( !fissile_data.empty( ) && is_last_command && !has_output )
            {
               last_fissile_output = fissile_data;

               outs << fissile_data;

               if( interactive )
                  outs << endl;

               has_output = true;
            }
         }
         else if( ( next[ pos ] == '=' ) && ( pos == next.size( ) - 1 ) )
         {
            if( dest_var == "?" )
               fissile_data.erase( );
            else if( dest_var == "!" )
               last_fissile_output.erase( );
            else
               fissile_values[ dest_var ] = string( );
         }
         else
         {
            if( next.size( ) )
            {
               char op = next[ pos ];

               char var_type;
               size_t offset = 1;

               if( ( op == '#' ) || ( op == '$' ) )
               {
                  op = c_fissile_op_none;
                  var_type = next[ pos ];
               }
               else
                  var_type = next[ pos + offset++ ];

               if( var_type == '@' )
               {
                  string src_var( next.substr( pos + 2 ) );

                  fissile_string value(
                   get_fissile_value( fissile_values, src_var, fissile_data, last_fissile_output ) );

                  if( dest_var == "?" )
                     fissile_data = handle_string_fissile_op(
                      fissile_values, op, value, fissile_data, use_special_fissile_character );
                  else if( dest_var == "!" )
                     last_fissile_output = handle_string_fissile_op(
                      fissile_values, op, value, last_fissile_output, use_special_fissile_character );
                  else
                     fissile_values[ dest_var ] = handle_string_fissile_op(
                      fissile_values, op, value, fissile_values[ dest_var ], use_special_fissile_character );
               }
               else if( var_type == '#' )
               {
                  fissile_string value(
                   get_fissile_value( fissile_values, dest_var, fissile_data, last_fissile_output, false ) );

                  fissile_string output( handle_numeric_fissile_op( fissile_values,
                   op, next.substr( pos + offset ), default_base, value, use_special_fissile_character ) );

                  if( op != c_fissile_op_none )
                  {
                     if( dest_var == "?" )
                        fissile_data = value;
                     else if( dest_var == "!" )
                        last_fissile_output = value;
                     else
                        fissile_values[ dest_var ] = value;
                  }
                  else if( !output.empty( ) )
                  {
                     last_fissile_output = output;

                     outs << output;

                     if( interactive )
                        outs << endl;

                     has_output = true;
                  }
               }
               else if( var_type == '$' )
               {
                  fissile_string value(
                   get_fissile_value( fissile_values, dest_var, fissile_data, last_fissile_output, false ) );

                  fissile_string output( handle_string_fissile_op(
                   fissile_values, op, next.substr( pos + offset ), value, use_special_fissile_character ) );

                  if( op != c_fissile_op_none )
                  {
                     if( dest_var == "?" )
                        fissile_data = output;
                     else if( dest_var == "!" )
                        last_fissile_output = output;
                     else
                        fissile_values[ dest_var ] = output;
                  }
                  else if( !output.empty( ) )
                  {
                     last_fissile_output = output;

                     outs << output;

                     if( interactive )
                        outs << endl;

                     has_output = true;
                  }
               }
               else if( var_type == '%' )
               {
                  set< string > items;

                  string value(
                   get_fissile_value( fissile_values, dest_var, fissile_data, last_fissile_output ) );

                  while( true )
                  {
                     string::size_type pos = value.find( ',' );

                     if( pos != 0 )
                        items.insert( value.substr( 0, pos ) );

                     if( pos == string::npos )
                        break;
                     else
                        value.erase( 0, pos + 1 );
                  }

                  string new_value;

                  for( set< string >::iterator i = items.begin( ); i != items.end( ); ++i )
                  {
                     if( !new_value.empty( ) )
                        new_value += ',';
                     new_value += *i;
                  }

                  fissile_values[ dest_var ] = new_value;
               }
               else
                  throw runtime_error( "invalid fissile variable expression: " + next );
            }
         }
      }
      else if( next[ 0 ] == '.' )
      {
         if( next.size( ) > 1 )
         {
            if( next[ 1 ] == '+' )
               use_special_fissile_character = true;
            else if( next[ 1 ] == '-' )
               use_special_fissile_character = false;
         }
      }
      else
         throw runtime_error( "unknown or invalid fissile command: " + next );

      if( cmds_allowed && ( --cmds_allowed == 0 ) && !cmds.empty( ) )
         throw runtime_error( "fissile maximum command limit exceeded" );
   }

   while( true )
   {
      map< string, fissile_string >::iterator i = fissile_values.lower_bound( "^" );

      if( ( i == fissile_values.end( ) )
       || i->first.empty( ) || ( i->first[ 0 ] != '^' ) )
         break;

      fissile_values.erase( i->first );
   }

   last_fissile_line = next_fissile_line;
}

}

struct console_command_handler::impl
{
   impl( ) : counter( 0 ), use_special_fissile_character( false ) { }

   ~impl( ) { input_file.close( ); output_file.close( ); }

   size_t counter;

   fissile_string fissile_data;

   string last_fissile_line;

   fissile_string last_fissile_output;

   bool use_special_fissile_character;

   map< string, fissile_string > fissile_values;

   map< string, unique_ptr< private_key > > secrets;

   fstream input_file;
   fstream output_file;
};

console_command_handler::console_command_handler( )
 :
 line_number( 0 ),
 input_depth( 0 ),
 p_std_err( &cerr ),
 p_std_out( &cout ),
 history_offset( 0 ),
 max_history_lines( c_default_max_history ),
 description_offset( 0 ),
 progress_output_count( 0 ),
 num_custom_startup_options( 0 ),
 ignore_prior( false ),
 is_reading_input( false ),
 had_progress_prefix( false ),
 is_skipping_to_label( false ),
 is_executing_commands( false ),
 allow_history_addition( true ),
 handling_startup_options( false )
{
#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
   if( isatty( STDIN_FILENO ) )
   {
      using_history( );

      // NOTE: In order for multi-line pastes to be handled as though
      // "enter" is pressed after each line need to switch this off.
      char* p_input_rc = strdup( "set enable-bracketed-paste off" );

      rl_parse_and_bind( p_input_rc );

      free( p_input_rc );
   }
#  endif
#endif
   add_option( c_prompt_prefix_option );

   for( size_t i = 0; i < c_max_args; i++ )
      args.push_back( string( ) );

   p_impl = new impl;

   for( size_t i = 0; i < sizeof( g_default_fissile_pairs ) / sizeof( g_default_fissile_pairs[ 0 ] ); i++ )
      p_impl->fissile_values.insert( make_pair( g_default_fissile_pairs[ i ].p_key, g_default_fissile_pairs[ i ].p_data ) );

   // NOTE: Add SP for appending a space.
   //
   // Example:
   //
   // ERROR=Invalid name.
   //
   // PREFIX=Error:$SP
   //
   // #$PREFIX$ERROR
   //
   set_environment_variable( c_env_var_sp, " " );

   set_environment_variable( c_env_var_ciyam_nested_level, "" );
}

console_command_handler::~console_command_handler( )
{
   clear_progress_output( true );

   delete p_impl;
}

bool console_command_handler::has_option_echo( ) const
{
   return has_option( c_cmd_echo );
}

bool console_command_handler::has_option_quiet( ) const
{
   return has_option( c_cmd_quiet );
}

bool console_command_handler::has_option_no_pause( ) const
{
   return has_option( c_cmd_no_pause );
}

bool console_command_handler::has_option_no_prompt( ) const
{
   return has_option( c_cmd_no_prompt );
}

bool console_command_handler::has_option_no_progress( ) const
{
   return has_option( c_cmd_no_progress );
}

bool console_command_handler::is_redirected_output( ) const
{
   return ( p_std_out == &p_impl->output_file );
}

void console_command_handler::clear_progress_output( bool finished )
{
   if( progress_output_count )
   {
      string prog_erase( progress_output_count, '\b' );

      if( has_option( c_cmd_monitor ) )
         put_line( prog_erase + string( progress_output_count, ' ' ) + prog_erase, false );
      else
      {
         if( is_stdout_console( ) && !is_redirected_output( ) )
         {
            *p_std_out << prog_erase << string( progress_output_count, ' ' ) << prog_erase;

            p_std_out->flush( );
         }
         else if( !finished )
            *p_std_out << endl;
      }

      progress_output_count = 0;
   }

   if( finished && had_progress_prefix )
   {
      if( !has_option( c_cmd_monitor ) )
         *p_std_out << endl;

      had_progress_prefix = false;
   }
}

void console_command_handler::perform_after_command_changes( )
{
   string::size_type max_size = 0;

   size_t num = get_num_commands( );

   for( size_t i = 0; i < num; i++ )
   {
      string name( get_command_name( i ) );

      string::size_type size( name.size( ) );

      if( size )
      {
         string usage( get_usage_for_command( name ) );

         if( !usage.empty( ) )
            size += usage.size( ) + 1;

         if( ( size > max_size ) && ( size <= c_max_usage_width ) )
            max_size = size;
      }
   }

   description_offset = max_size + 1;
}

string console_command_handler::format_usage_output(
 const string& command, const string& usage, const string& description ) const
{
   string retval( command );

   if( !usage.empty( ) )
   {
      retval += ' ';
      retval += usage;
   }

   size_t start( retval.length( ) );

   if( retval.size( ) > c_max_usage_width )
   {
      start = 0;
      retval += '\n';
   }

   if( !description.empty( ) )
   {
      if( start < description_offset && description_offset - start )
         retval += string( description_offset - start, ' ' );

      retval += '(';
      retval += description;
      retval += ')';
   }

   return retval;
}

void console_command_handler::preprocess_command_and_args( string& str, const string& cmd_and_args, bool skip_command_usage )
{
   str = cmd_and_args;

   remove_trailing_cr_from_text_file_line( str );

   string error_message;

   if( handling_startup_options )
   {
      if( !str.empty( ) )
      {
         if( str[ 0 ] == c_option_prefix )
            str.erase( 0, 1 );

         // NOTE: Options can optionally be double prefixed (to
         // be consistent with the Linux "long" option format).
         if( !str.empty( ) && ( str[ 0 ] == c_option_prefix ) )
            str.erase( 0, 1 );

         if( !str.empty( ) )
         {
            if( ( str[ 0 ] == c_output_command_usage ) || ( str == string( c_help_command ) ) )
            {
               if( get_command_processor( ) )
                  get_command_processor( )->output_command_usage( "" );

               str.erase( );
            }
         }
      }
   }
   else
   {
      if( !is_executing_commands )
         ++line_number;

      string str_for_history( str );

      // NOTE: The history line is stored before prompted input to
      // prevent accidental infinite looping so for something like
      // "Yes, No, All or Quit" the "All" assignment would require
      // being in a conditional to prevent all further prompts.
      if( !str.empty( )
       && !is_skipping_to_label
       && dummy_conditions.empty( )
       && ( conditions.empty( ) || conditions.back( ) ) )
      {
         // NOTE: Special case for "$VAR" which will replace the line
         // with the environment variable before processing which can
         // be used in order to modify prompted input whilst looping.
         if( str[ 0 ] == c_environment_variable_marker_1 )
         {
            string suffix;

            string::size_type pos = str.find( ' ' );

            if( pos != string::npos )
            {
               suffix = str.substr( pos );

               str.erase( pos );
            }

            str = get_environment_variable( str.substr( 1 ) ) + suffix;
         }

         if( str[ 0 ] == c_prompted_input_prefix )
         {
            string msg( c_default_value_prompt );

            if( str.length( ) > 1 )
               msg = str.substr( 1 );

            clear_progress_output( false );

            if( !is_choice_input( msg ) )
            {
               string prompt( msg );

               // NOTE: If wanting to use a different
               // prompt to the variable name need to
               // prefix the variable assignment with
               // a ':' as per the following example.
               //
               // &Enter value: :VALUE=
               // #VALUE is: $VALUE
               string::size_type pos = msg.rfind( ':' );

               if( pos != string::npos )
               {
                  prompt = msg.substr( 0, pos );

                  msg.erase( 0, pos + 1 );
               }

               unescape( prompt, c_special_characters );

               str = msg + get_line( prompt.c_str( ), false );
            }
            else
               str = get_input_from_choices( msg + ' ' );
         }
      }

      string error_context;

      if( script_file.empty( ) )
         error_context = " at line #" + to_string( line_number );
      else
         error_context = " processing script '" + script_file + "' at line #" + to_string( line_number );

      if( is_skipping_to_label || !conditions.empty( ) )
      {
         if( !str.empty( ) && ( str[ 0 ] != c_envcond_command_prefix ) )
         {
            if( is_skipping_to_label || !conditions.back( ) || !dummy_conditions.empty( ) )
               str.erase( );
         }
      }

      bool was_password = false;

      bool add_to_history = allow_history_addition;

      // NOTE: Any single space prefixed command will not be added to history.
      if( !str.empty( ) && ( str[ 0 ] == ' ' ) )
      {
         str.erase( 0, 1 );
         add_to_history = false;

         clear_key( str_for_history );
      }

      bool skip_replacements = false;

      // NOTE: Any underbar prefixed command will skip the variable replacements.
      if( !str.empty( ) && ( str[ 0 ] == '_' ) )
      {
         str.erase( 0, 1 );
         skip_replacements = true;
      }

      string::size_type pos = str.find( ' ' );
      string::size_type apos = string::npos;

      if( isalpha( str[ 0 ] ) )
      {
         apos = str.find( c_environment_variable_assign );

         if( apos > pos )
            apos = string::npos;
      }

      if( has_option( c_cmd_echo ) )
      {
         if( str.empty( ) )
         {
            if( !has_option( c_cmd_quiet ) )
            {
               // NOTE: If using echo and not quiet then any commands that are
               // not being executed due to a conditional are output as though
               // they are comments (which can be helpful for debugging).
               if( str_for_history.empty( ) )
                  cout << endl;
               else
                  cout << c_comment_command_prefix << str_for_history << endl;
            }
         }
         else if( ( str[ 0 ] != c_quiet_command_prefix )
          && ( str[ 0 ] != c_comment_command_prefix ) && ( str[ 0 ] != c_history_command_prefix )
          && ( ( ( apos == string::npos ) && ( str[ 0 ] != c_read_input_prefix )
          && ( str[ 0 ] != c_write_output_prefix ) && ( str[ 0 ] != c_system_command_prefix )
          && ( str[ 0 ] != c_envcond_command_prefix ) && ( str[ 0 ] != c_message_command_prefix ) )
          || !has_option( c_cmd_quiet ) ) )
            cout << str << endl;
      }

      if( !str.empty( ) )
      {
         string assign_env_var_name;

         if( apos != string::npos )
         {
            // NOTE: Avoid creating a temporary string.
            assign_env_var_name.resize( apos );
            memcpy( &assign_env_var_name[ 0 ], &str[ 0 ], apos );

            str.erase( 0, apos + 1 );
         }

         if( !skip_replacements )
         {
            bool is_condition = false;

            // NOTE: For conditional tests the environment variable replacements need to be
            // escaped (to prevent incorrect parsing due to unexpected special characters).
            if( ( str.find( c_cond_prefix_1 ) == 0 ) || ( str.find( c_cond_prefix_2 ) == 0 ) )
               is_condition = true;

            // NOTE: First try the format %<name>% and %* or %0..9 then try $* or $0..9 and $<name> so
            // console scripts can utilise either (or a combination) of these two environment variable
            // styles. The %<name>% has to be replaced before trying %* and %0..9 otherwise the second
            // % could confuse the replacement (if it is followed by a * or 0..9).
            if( !is_condition )
               replace_quoted_environment_variables( str );
            else
               replace_quoted_environment_variables( str, c_environment_variable_marker_2, "\\\"\n" );

            replace_input_arg_values( str, args, c_environment_variable_marker_2 );

            replace_input_arg_values( str, args, c_environment_variable_marker_1 );

            if( !is_condition )
               replace_unquoted_environment_variables( str );
            else
               replace_unquoted_environment_variables( str, c_environment_variable_marker_1, "\\\"\n" );

            // NOTE: With either format doubled tokens (but not %LIKE%%THIS%) are replaced by a single.
            string doubled_marker_1( 2, c_environment_variable_marker_1 );
            replace( str, doubled_marker_1, string( 1, c_environment_variable_marker_1 ) );

            string doubled_marker_2( 2, c_environment_variable_marker_2 );
            replace( str, doubled_marker_2, string( 1, c_environment_variable_marker_2 ) );
         }

         // NOTE: For environment variable assignment VAR=@file:<fname> allows the variable to be set
         // to the file's content or even to the output of a system call using VAR=@file:~<cmd> (with
         // both the stdout and stderr output being redirected to a temporary file). Another usage is
         // VAR=@<expression>[<op>:] where the expression can be a special symbol (such as "unix" for
         // unix time stamp) or a single simple math operation between two numbers. This is useful to
         // work out the unix time stamp value one hour from the current time with the following:
         //
         // TIME=@unix+3600
         //
         // or to do something a little more exotic such as this:
         //
         // HRS_01=3600
         // HRS_24=@$HRS_01*24
         // TIME=@unix+$HRS_24
         //
         // Transformation functions can also be provided in the form VAR=@<func>:<lit> such as:
         //
         // HEX_LITTLE_ENDIAN=@hexlit:$TIME
         //
         // and a simple sub-string transformation function is also available:
         //
         // FIRST_FOUR_BYTES=@substr:0,8:$HEX_LITTLE_ENDIAN
         //
         // It is also possible to assign an environment variable to a FISSILE expression. Instead of
         // the usual @ use a * prefix for this. The following example is a binary to decimal literal
         // conversion followed then by the hexadecimal equivalent (noting that the value used in the
         // second expression was the one stored in the first).
         //
         // DEC=*#=2#11011 #
         // HEX=*#16
         //
         // Imagine if there was no @hexlit transformation but there was a @hexbig (of course if this
         // function wasn't one of a pair it would probably have a different name such as just @hex).
         // For the sake of demonstration let's just assume that to be the case. Now of course if one
         // needs to reverse the endian one could always add the missing @hexlit function but that is
         // something that would require recompiling the software (which is likely not what you might
         // want to be doing with a production system). This is where the FISSILE language (as tricky
         // as it is) can help out as it is entirely interpreted (so you can always add new functions
         // at runtime with it). To solve this fictitious example we'll first break down this problem
         // into several parts (partly why the language name was chosen is the approach needed to use
         // it effectively is to always break down the problem into a set of functional operations).
         //
         // First let's define a "split.n" function that will let us split an arbitrary string into a
         // set of items each having (at most) "n" characters (to test: TEST=*!split.n?2,01020304).
         //
         // *@split.n.add.char=$<^z,^y
         // *@split.n.add.sep=$?^z!!_@^z+$,
         // *@split.n.loop=$?^x!!_<^y_>^x,^w_!split.n.add.char_!split.n.loop
         // *@split.n.item=$?@?!!_!split.n.add.sep_@^x=@^n_@^w=_@^y=_!split.n.loop_!split.n.item
         // *@split.n=$@^n=_<<^n_@^nn=$@^n=#_@^nn+@^n_!^nn_@^z=_!split.n.item_@?=@^z
         //
         // Now let's define a "reverse.set" function that will reverse the order of items in a set.
         //
         // *@reverse.set.final=$@?=@^z
         // *@reverse.set.next=$?^x!!reverse.set.final_>>^x,^y_<<^z,^y_!reverse.set.next
         // *@reverse.set=$@^x=@?_@^y=_@^z=_!reverse.set.next
         //
         // Next we'll define a "join" function that joins the items from a set into one string (that
         // can be tested with: TEST=*!join)
         //
         // *@join.next=$?@?!!_<<^y_@^x+@^y_@^y=_!join.next
         // *@join=$@^x=_@^y=_!join.next_@?=@^x
         //
         // And we'll define a helper function to use the previous functions for our specific purpose.
         //
         // *@reverse_hex=$@^x=$!split.n?2,_@^x+@?_!^x_!reverse.set_!join_@?
         //
         // Finally let's use the newly created FISSILE functions to reverse the endianness.
         //
         // TIME=@unix:
         // HEX_BIG_ENDIAN=@hexbig:$TIME
         // LAST_FOUR_BYTES=@substr:8:$HEX_BIG_ENDIAN
         // LAST_FOUR_REVERSED=*!reverse_hex?$LAST_FOUR_BYTES
         //
         if( !assign_env_var_name.empty( ) )
         {
            bool handled = false;
            bool not_replaced = false;

            if( !str.empty( ) && ( str[ 0 ] == c_env_assign_function_prefix ) )
            {
               str.erase( 0, 1 );

               if( !str.empty( ) )
               {
                  // NOTE: There needs to have been at least
                  // one character before a valid operator.
                  pos = str.find_first_of( "+-*/#=<>:", 1 );

                  int64_t val = 0;
                  int64_t rval = 0;
                  int64_t sval = 0;

                  string lhs;

                  if( pos != string::npos )
                  {
                     // NOTE: Avoid a temporary string.
                     lhs.resize( pos );

                     memcpy( &lhs[ 0 ], &str[ 0 ], pos );
                  }

                  if( lhs == string( c_unix_time ) )
                     val = unix_time( );

                  if( pos != string::npos )
                  {
                     char op = str[ pos ];

                     bool or_equal = false;
                     bool is_second = false;
                     bool is_negative = false;
                     bool was_transform = false;
                     bool second_negative = false;

                     for( size_t i = pos + 1; i < str.length( ); i++ )
                     {
                        char ch = str[ i ];

                        if( i == pos + 1 )
                        {
                           if( ch == '+' )
                              continue;
                           else if( ch == '=' )
                           {
                              or_equal = true;

                              continue;
                           }
                           else if( ch == '-' )
                           {
                              is_negative = true;

                              continue;
                           }
                        }

                        // NOTE: Determines a numeric value
                        // which can also be in the form of
                        // a pair of numbers separated with
                        // a '+' or '-'.
                        if( ( ch >= '0' ) && ( ch <= '9' ) )
                        {
                           if( !is_second )
                           {
                              rval *= 10;
                              rval += ( ch - '0' );
                           }
                           else
                           {
                              sval *= 10;
                              sval += ( ch - '0' );
                           }
                        }
                        else if( !is_second && ( ( ch == '+' ) || ( ch == '-' ) ) )
                        {
                           is_second = true;

                           if( ch == '-' )
                              second_negative = true;
                        }
                        else
                           break;
                     }

                     if( is_negative )
                        rval *= -1;

                     if( second_negative )
                        sval *= -1;

                     rval += sval;

                     if( !val )
                     {
                        if( op == ':' )
                        {
                           was_transform = true;

                           if( lhs == c_function_date )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              string mask;

                              string::size_type mpos = rhs.find( ':' );

                              if( mpos != string::npos )
                              {
                                 mask = rhs.substr( mpos + 1 );

                                 rhs.erase( mpos );
                              }

                              if( rhs == c_unix_time )
                                 val = unix_time( );
                              else
                              {
                                 val = from_string< int64_t >( rhs );

                                 // NOTE: For values that were obtained
                                 // using "unix_unique" (or Javascript)
                                 // need to divide by one thousand.
                                 if( val >= 1000000000000 )
                                    val /= 1000;
                              }

                              date_time local( date_time::local( val ) );

                              if( !mask.empty( ) )
                                 str = format_date_time( local, mask );
                              else
                                 str = local.as_string( e_time_format_hhmmss, true );
                           }
                           else if( lhs == c_function_file )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              if( !rhs.empty( )
                               && ( rhs[ 0 ] == c_system_command_prefix ) )
                              {
                                 string tmp_name( "/tmp/" + uuid( ).as_string( ) );

                                 rhs += " >" + tmp_name + " 2>&1";

                                 system_command( rhs.c_str( ) + 1 );

                                 str = buffer_file_lines( tmp_name );

                                 file_remove( tmp_name );
                              }
                              else if( !rhs.empty( ) )
                              {
                                 if( file_exists( rhs ) )
                                    str = buffer_file_lines( rhs );
                                 else
                                    error_message = "file '" + rhs + "' not found";
                              }
                           }
                           else if( lhs == c_function_line )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              if( rhs.empty( ) )
                              {
                                 if( !p_impl->input_file )
                                    str.erase( );
                                 else
                                 {
                                    getline( p_impl->input_file, str );

                                    if( p_impl->input_file.eof( ) )
                                       p_impl->input_file.close( );
                                 }
                              }
                              else if( rhs == "?" )
                              {
                                 if( !p_impl->input_file )
                                    str.erase( );
                                 else
                                    str = c_has_more;
                              }
                              else if( !file_exists( rhs ) )
                                 error_message = "file '" + rhs + "' not found";
                              else
                              {
                                 if( p_impl->input_file )
                                    p_impl->input_file.close( );

                                 p_impl->input_file.open( rhs.c_str( ) );

                                 getline( p_impl->input_file, str );

                                 if( p_impl->input_file.eof( ) )
                                    p_impl->input_file.close( );
                              }
                           }
                           else if( lhs == c_function_bytes )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              str = format_bytes( from_string< int64_t >( rhs ) );
                           }
                           else if( lhs == c_function_crypt )
                           {
                              string::size_type dpos = str.find( op, pos + 1 );

                              if( dpos != string::npos )
                              {
                                 string rhs( str.substr( dpos + 1 ) );

                                 str.erase( dpos );

                                 str.erase( 0, pos + 1 );

                                 pos = str.find( ' ' );

                                 // NOTE: The key can optionally be prefixed with
                                 // the specific stream cipher algorithm (such as
                                 // "cc <key>") and to any avoid possible parsing
                                 // issues keys should be either in hex or base64
                                 // URL format.
                                 string cipher( ( pos != string::npos )
                                  ? str.substr( 0, pos ) : stream_cipher_string( ) );

                                 if( pos != string::npos )
                                    str.erase( 0, pos + 1 );

                                 // NOTE: If CIYAM_DUMMY_VARIABLE is the assignment variable
                                 // name then assumes that RHS is a file and does not assign
                                 // anything.
                                 if( assign_env_var_name == c_env_var_ciyam_dummy_variable )
                                 {
                                    fstream fs;
                                    fs.open( rhs.c_str( ), ios::in | ios::out | ios::binary );

                                    crypt_stream( fs, str, stream_cipher_value( cipher ) );

                                    fs.close( );
                                 }
                                 else
                                 {
                                    stringstream ss( hex_decode( rhs ) );

                                    crypt_stream( ss, str, stream_cipher_value( cipher ) );

                                    clear_key( str );

                                    str = hex_encode( ss.str( ) );
                                 }
                              }
                           }
                           else if( lhs == c_function_files )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              vector< string > includes;
                              vector< string > excludes;

                              pos = rhs.find( op );

                              size_t chunk_size = 0;

                              // NOTE: Allows for a comma separated list of strings to
                              // act as includes/excludes (prefix with ^ for excludes)
                              // for filtering file names. XX=@files:/path:^.tmp,^.sav
                              if( pos != string::npos )
                              {
                                 string all_extras( rhs.substr( pos + 1 ) );

                                 rhs.erase( pos );

                                 pos = all_extras.find( ':' );

                                 if( pos != string::npos )
                                 {
                                    chunk_size = unformat_bytes( all_extras.substr( pos + 1 ) );
                                    all_extras.erase( pos );
                                 }

                                 if( !all_extras.empty( ) )
                                    split_all_extras( all_extras, includes, excludes );
                              }

                              // NOTE: Ensure the path ends with a '/'.
                              if( rhs.empty( ) )
                                 rhs = "./";
                              else if( rhs[ rhs.length( ) - 1 ] != '/' )
                                 rhs += '/';

                              bool is_single_file_name = false;

                              if( excludes.empty( ) && ( includes.size( ) == 1 ) )
                              {
                                 string::size_type pos = includes[ 0 ].find_first_of( "?*" );

                                 if( pos == string::npos )
                                    is_single_file_name = true;
                              }

                              str.erase( );

                              set< string > results;

                              if( is_single_file_name )
                              {
                                 string single_file_name( includes[ 0 ] );

                                 if( file_exists( rhs + single_file_name ) )
                                    insert_name_or_chunks( single_file_name, rhs + single_file_name, chunk_size, results );
                              }
                              else
                              {
                                 file_filter ff;

                                 fs_iterator ffsi( rhs, &ff );

                                 while( ffsi.has_next( ) )
                                 {
                                    string next( ffsi.get_name( ) );

                                    if( !should_be_included( next, includes, excludes ) )
                                       continue;

                                    insert_name_or_chunks( next, ffsi.get_full_name( ), chunk_size, results );
                                 }
                              }

                              str = join( results, '\n' );
                           }
                           else if( lhs == c_function_lower )
                              str = lower( str.substr( pos + 1 ) );
                           else if( lhs == c_function_paths )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              vector< string > includes;
                              vector< string > excludes;

                              pos = rhs.find( op );

                              // NOTE: Allows for a comma separated list of strings to
                              // act as includes/excludes (prefix with ^ for excludes)
                              // for filtering path names. XX=@paths:/path:^.tmp,^.sav
                              if( pos != string::npos )
                              {
                                 string all_extras( rhs.substr( pos + 1 ) );
                                 rhs.erase( pos );

                                 if( !all_extras.empty( ) )
                                    split_all_extras( all_extras, includes, excludes );
                              }

                              if( rhs.empty( ) )
                                 rhs = "./";

                              absolute_path( rhs, rhs );

                              directory_filter df;

                              fs_iterator dfsi( rhs, &df );

                              str.erase( );

                              set< string > results;

                              size_t len = rhs.length( ) + 1;

                              while( dfsi.has_next( ) )
                              {
                                 string next_path( dfsi.get_full_name( ) );

                                 if( next_path.length( ) <= len )
                                    continue;

                                 if( !should_be_included( next_path.substr( len ), includes, excludes ) )
                                    continue;

                                 results.insert( next_path.substr( len ) );
                              }

                              str = join( results, '\n' );
                           }
                           else if( lhs == c_function_regex )
                           {
                              string::size_type dpos = str.find( op, pos + 1 );

                              if( dpos == string::npos )
                                 str.erase( );
                              else
                              {
                                 string rhs( str.substr( dpos + 1 ) );

                                 str.erase( dpos );

                                 str.erase( 0, pos + 1 );

                                 regex re( str );

                                 size_t length = 0;

                                 pos = re.search( rhs, &length );

                                 if( pos == string::npos )
                                    str.erase( );
                                 else
                                    str = rhs.substr( pos, length );
                              }
                           }
                           else if( lhs == c_function_upper )
                              str = upper( str.substr( pos + 1 ) );
                           else if( lhs == c_function_aschex )
                              str = hex_encode( unescaped( str.substr( pos + 1 ), c_special_characters ) );
                           else if( lhs == c_function_dechex )
                           {
                              int64_t val = from_string< int64_t >( str.substr( pos + 1 ) );

                              stringstream ss;
                              ss << hex << val;

                              str = ss.str( );
                           }
                           else if( lhs == c_function_eraser )
                           {
                              str.erase( 0, pos + 1 );

                              size_t len = str.length( );

                              str = string( len, '\b' );
                              str += string( len, ' ' );
                              str += string( len, '\b' );
                           }
                           else if( lhs == c_function_hexasc )
                              str = hex_decode( str.substr( pos + 1 ) );
                           else if( lhs == c_function_hexdec )
                           {
                              int64_t val;

                              stringstream ss( str.substr( pos + 1 ) );
                              ss >> hex >>  val;

                              str = to_string( val );
                           }
                           else if( ( lhs == c_function_hexbig ) || ( lhs == c_function_hexlit ) )
                           {
                              str = hex_encode( ( const unsigned char* )&rval, sizeof( rval ) );
#ifdef LITTLE_ENDIAN
                              if( lhs == c_function_hexbig )
                                 str = hex_reverse( str );
#else
                              if( lhs == c_function_hexlit )
                                 str = hex_reverse( str );
#endif
                           }
                           else if( lhs == c_function_padlen )
                           {
                              pos = str.find( op, pos + 1 );

                              if( pos != string::npos )
                              {
                                 string rhs( str.substr( pos + 1 ) );

                                 char pad = '0';

                                 str.erase( pos );

                                 pos = str.find( ',' );

                                 if( pos != string::npos )
                                    pad = str[ pos + 1 ];

                                 bool right = false;

                                 if( rval < 0 )
                                 {
                                    rval *= -1;
                                    right = true;
                                 }

                                 while( rhs.length( ) < rval )
                                    rhs = ( right ? rhs + pad : pad + rhs );

                                 str = rhs;
                              }
                           }
                           else if( lhs == c_function_public )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              if( !p_impl->secrets.count( rhs ) )
                                 str.erase( );
                              else
                                 str = p_impl->secrets[ rhs ]->get_public( );
                           }
                           else if( lhs == c_function_repstr )
                           {
                              pos = find_non_escaped_char( str, op, pos + 1 );

                              if( pos != string::npos )
                              {
                                 string rhs( str.substr( pos + 1 ) );

                                 str.erase( pos );
                                 pos = find_non_escaped_char( str, '/' );

                                 string find, repl;
                                 find = str.substr( 0, pos );

                                 find.erase( 0, CONST_LENGTH( c_function_repstr ) + 1 );

                                 if( pos != string::npos )
                                    repl = str.substr( pos + 1 );

                                 unescape( find, c_special_characters );
                                 unescape( repl, c_special_characters );

                                 str = replace( rhs, find, repl );
                              }
                           }
                           else if( lhs == c_function_secret )
                           {
                              key_curve secret_curve = c_default_key_curve;

                              string rhs( str.substr( pos + 1 ) );

                              bool is_erase = false;

                              if( rhs.empty( ) )
                                 rhs = uuid( ).as_string( );
                              else
                              {
                                 if( rhs[ 0 ] == '~' )
                                 {
                                    is_erase = true;

                                    rhs.erase( 0, 1 );
                                 }
                                 else
                                 {
                                    string::size_type pos = rhs.find( ' ' );

                                    // NOTE: If "rhs" is the curve name and either nothing or
                                    // or one space follows it then create a key using a UUID
                                    // for the specified (rather than the default) "curve".
                                    if( ( rhs.length( ) == 2 ) || ( pos != string::npos ) )
                                    {
                                       secret_curve = key_curve_value( rhs.substr( 0, pos ) );

                                       if( ( pos != string::npos ) && ( pos != rhs.length( ) - 1 ) )
                                          rhs.erase( 0, pos + 1 );
                                       else
                                          rhs = uuid( ).as_string( );
                                    }
                                 }
                              }

                              clear_key( str );

                              if( is_erase )
                                 p_impl->secrets.erase( rhs );
                              else if( p_impl->secrets.size( ) >= c_max_secret_keys )
                                 throw runtime_error( "maximum secret keys are currently in use" );
                              else
                              {
                                 string name( to_comparable_string( p_impl->counter++, false, 6 ) );

                                 str = name;

                                 p_impl->secrets.insert( make_pair( name, new private_key( rhs, secret_curve ) ) );
                              }
                           }
                           else if( lhs == c_function_sha256 )
                              str = sha256( str.substr( pos + 1 ) ).get_digest_as_string( );
                           else if( lhs == c_function_shared )
                           {
                              string::size_type ppos = str.find( op, pos + 1 );

                              if( ppos == string::npos )
                                 str.erase( );
                              else
                              {
                                 string rhs( str.substr( ppos + 1 ) );

                                 str.erase( ppos );

                                 str.erase( 0, pos + 1 );

                                 if( !p_impl->secrets.count( str ) )
                                    str.erase( );
                                 else
                                 {
                                    public_key pub_key( rhs );

                                    str = p_impl->secrets[ str ]->construct_shared( pub_key );
                                 }
                              }
                           }
                           else if( lhs == c_function_strlen )
                              str = to_string( str.length( ) - pos - 1 );
                           else if( lhs == c_function_strlit )
                           {
                              // NOTE: Although it appears to do little more than simple
                              // unescaping this function is required in order to handle
                              // values that could start with a '@' character (otherwise
                              // they are likely to be parsed as a numerical operation).
                              str = unescaped( str.substr( pos + 1 ), c_special_characters );
                           }
                           else if( lhs == c_function_strpos )
                           {
                              pos = find_non_escaped_char( str, op, pos + 1 );

                              if( pos != string::npos )
                              {
                                 string rhs( str.substr( pos + 1 ) );

                                 str.erase( pos );

                                 pos = str.find( op );

                                 str.erase( 0, pos + 1 );

                                 unescape( str, c_special_characters );

                                 pos = rhs.find( str );

                                 if( pos == string::npos )
                                    str.erase( );
                                 else
                                    str = to_string( pos );
                              }
                           }
                           else if( lhs == c_function_substr )
                           {
                              pos = str.find( op, pos + 1 );

                              if( pos != string::npos )
                              {
                                 string rhs( str.substr( pos + 1 ) );

                                 str.erase( pos );

                                 pos = str.find( ',' );

                                 if( pos != string::npos )
                                 {
                                    int len = atoi( str.substr( pos + 1 ).c_str( ) );

                                    // NOTE: Use of a negative value for "len" will treat the
                                    // value as being that number less than the size of "rhs"
                                    // while 0 will keep all remaining characters.
                                    if( len <= 0 )
                                    {
                                       len *= -1;

                                       if( len >= rhs.size( ) )
                                          len = 0;
                                       else
                                          len = rhs.size( ) - len;
                                    }

                                    if( rhs.size( ) > ( rval + len ) )
                                       str = rhs.substr( rval, len );
                                    else if( rhs.size( ) > rval )
                                       str = rhs.substr( rval );
                                    else
                                       str.erase( );
                                 }
                                 else
                                 {
                                    // NOTE: Use of a negative value for "rval" will result
                                    // in the value becoming the last X characters of "rhs".
                                    if( rval < 0 )
                                    {
                                       rval *= -1;

                                       if( rval >= rhs.size( ) )
                                          str = rhs;
                                       else
                                          str = rhs.substr( rhs.size( ) - rval );
                                    }
                                    else
                                    {
                                       if( rhs.size( ) > rval )
                                          str = rhs.substr( rval );
                                       else
                                          str.erase( );
                                    }
                                 }

                                 unescape( str );
                              }
                           }
                           else if( lhs == c_function_base64 )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              if( !rhs.empty( ) )
                              {
                                 // NOTE: Need to use ':' as a prefix for
                                 // unencoded characters (otherwise would
                                 // be potentially ambiguous). The use of
                                 // unescape is required as escaping will
                                 // have taken place when encoded.
                                 if( rhs[ 0 ] == op )
                                    str = base64::encode( rhs.substr( 1 ), true );
                                 else
                                 {
                                    if( base64::valid_characters( rhs, true ) )
                                       str = unescaped( base64::decode( rhs, true ) );
                                 }
                              }
                           }
                           else if( lhs == c_function_entropy )
                           {
                              string::size_type tpos = str.find( op, pos + 1 );

                              if( tpos == string::npos )
                                 str.erase( );
                              else
                              {
                                 string rhs( str.substr( tpos + 1 ) );

                                 str.erase( tpos );

                                 str.erase( 0, pos + 1 );

                                 pos = str.find( ',' );

                                 size_t minimum = from_string< size_t >( str.substr( 0, pos ) );

                                 size_t max_extra = 0;

                                 if( pos != string::npos )
                                    max_extra = from_string< size_t >( str.substr( pos + 1 ) );

                                 str = random_characters( minimum, max_extra, printable_type_from_string( rhs ) );
                              }
                           }
                           else if( lhs == c_function_hmac256 )
                           {
                              string::size_type mpos = str.find( op, pos + 1 );

                              if( mpos == string::npos )
                                 str.erase( );
                              else
                              {
                                 string rhs( str.substr( mpos + 1 ) );

                                 str.erase( mpos );

                                 str.erase( 0, pos + 1 );

                                 // NOTE: If the message starts with
                                 // an "@" followed by the name of a
                                 // file that exists it will instead
                                 // use file content as the message.
                                 if( ( rhs.length( ) > 2 )
                                  && ( ( rhs[ 0 ] == '@' )
                                  && file_exists( rhs.substr( 1 ) ) ) )
                                    rhs = buffer_file( rhs.substr( 1 ) );

                                 str = hmac_sha256( str, rhs );

                                 clear_key( rhs );
                              }
                           }
                           else if( lhs == c_function_reverse )
                           {
                              str.erase( 0, pos + 1 );

                              reverse( str.begin( ), str.end( ) );
                           }
                           else if( lhs == c_function_set_sort )
                           {
                              pos = str.find( op, pos + 1 );

                              if( pos != string::npos )
                              {
                                 string rhs( str.substr( pos + 1 ) );

                                 str.erase( pos );

                                 pos = str.find( op );

                                 str = str.substr( pos + 1 );

                                 string prefix;

                                 // NOTE: Will retain a single separator prefix.
                                 if( !rhs.empty( ) && ( rhs.find( str ) == 0 ) )
                                 {
                                    prefix += str;

                                    rhs.erase( 0, str.length( ) );
                                 }

                                 if( !rhs.empty( ) )
                                 {
                                    set< string > items;

                                    split( rhs, items, str );

                                    rhs.erase( );

                                    for( set< string >:: const_iterator ci = items.begin( ); ci != items.end( ); ++ci )
                                    {
                                       if( !rhs.empty( ) )
                                          rhs += str;

                                       rhs += *ci;
                                    }
                                 }

                                 str = prefix + rhs;
                              }
                           }
                           else if( ( lhs == c_function_set_all_in )
                            || ( lhs == c_function_set_not_in ) )
                           {
                              string rhs( str.substr( pos + 1 ) );

                              bool exclude = false;

                              // NOTE: Simple function which takes
                              // two lists and returns all the LHS
                              // items (not) found in the RHS set.
                              if( lhs == c_function_set_not_in )
                                 exclude = true;

                              if( !rhs.empty( ) )
                              {
                                 string sep( "," );

                                 pos = rhs.find( ':' );

                                 if( pos != string::npos )
                                 {
                                    sep = rhs.substr( 0, pos );

                                    rhs.erase( 0, pos + 1 );
                                 }

                                 pos = rhs.find( ' ' );

                                 str = rhs.substr( 0, pos );

                                 vector< string > lhs_items;

                                 split( rhs.substr( 0, pos ), lhs_items, sep );

                                 if( pos != string::npos )
                                 {
                                    str.erase( );

                                    set< string > rhs_items;

                                    split( rhs.substr( pos + 1 ), rhs_items, sep );

                                    for( size_t i = 0; i < lhs_items.size( ); i++ )
                                    {
                                       string next( lhs_items[ i ] );

                                       if( next.empty( ) )
                                          continue;

                                       bool check = rhs_items.count( next );

                                       if( exclude )
                                          check = !check;

                                       if( check )
                                       {
                                          if( !str.empty( ) )
                                             str += sep;

                                          str += next;
                                       }
                                    }
                                 }
                              }
                           }
                           else if( lhs == c_function_duration )
                           {
                              string::size_type xpos = str.find( op, pos + 1 );

                              string extra;

                              if( xpos != string::npos )
                              {
                                 extra = str.substr( pos + 1, xpos - pos - 1 );
                                 pos = xpos;
                              }

                              int val = from_string< int >( str.substr( pos + 1 ) );

                              str = format_duration( val, extra );
                           }
                           else if( lhs == c_function_filename )
                           {
                              bool has_utf = false;

                              try
                              {
                                 str.erase( 0, pos + 1 );

                                 pos = str.rfind( '/' );

                                 if( pos != string::npos )
                                    str.erase( 0, pos + 1 );

                                 if( !str.empty( ) )
                                    str = valid_file_name( str, &has_utf, false, false );

                                 // NOTE: Further constraints are to ensure
                                 // a file name does not include the parent
                                 // directory, include spaces that are just
                                 // a single separator or is a hidden file.
                                 while( str.find( ".." ) != string::npos )
                                    replace( str, "..", "" );

                                 while( str.find( "  " ) != string::npos )
                                    replace( str, "  ", " " );

                                 while( !str.empty( ) && ( str[ 0 ] == ' ' ) )
                                    str.erase( 0, 1 );

                                 while( !str.empty( ) && ( str[ 0 ] == '.' ) )
                                    str.erase( 0, 1 );
                              }
                              catch( ... )
                              {
                                 str.erase( );
                              }

                              // NOTE: A name containing spaces, single
                              // quotes or "specials" is double quoted.
                              // If the name is only comprised of these
                              // characters then it will be erased.
                              if( str.find_first_of( " '&~" ) != string::npos )
                              {
                                 // NOTE: While a name is surrounded by single
                                 // quote characters will first remove these.
                                 while( ( str.length( ) > 1 )
                                  && ( ( str[ 0 ] == '\'' ) && ( str[ str.length( ) - 1 ] == '\'' ) ) )
                                    str = str.substr( 1, str.length( ) - 2 );

                                 if( str.find_first_not_of( " '&~" ) == string::npos )
                                    str.erase( );

                                 if( !str.empty( ) )
                                    str = '"' + str + '"';
                              }

                              if( str.empty( ) )
                                 str = "BAD";
                           }
                           else if( lhs == c_function_fullpath )
                           {
                              string abs_path;

                              absolute_path( str.substr( pos + 1 ), abs_path );

                              str = abs_path;
                           }
                           else if( lhs == c_function_password )
                           {
                              string rhs( &str[ pos + 1 ] );

                              pos = rhs.find( ':' );

                              string pubkey;

                              if( pos != string::npos )
                              {
                                 pubkey = rhs.substr( pos + 1 );
                                 rhs.erase( pos + 1 );
                              }

                              if( !rhs.empty( ) )
                                 rhs += ' ';
                              else
                                 rhs = string( "Enter Password: " );

                              was_password = true;

                              char buffer[ c_max_pwd_size ];

                              unescape( rhs, c_special_characters );

                              get_password( rhs.c_str( ), buffer, c_max_pwd_size );

                              size_t pwd_len = strlen( buffer );

                              string password_append( get_environment_variable( c_env_var_ciyam_password_append ) );

                              str.reserve( pwd_len + password_append.length( ) + 1 );

                              str.resize( pwd_len );

                              // NOTE: Is reserving and resizing then
                              // using "strncpy" to prevent temporary
                              // strings from being constructed.
                              strncpy( &str[ 0 ], buffer, pwd_len );

                              memset( buffer, '\0', c_max_pwd_size );

                              // NOTE: If the password append was provided then will append it
                              // unless any provided password append length has been exceeded.
                              if( !password_append.empty( ) )
                              {
                                 string pwd_append_len( get_environment_variable( c_env_var_ciyam_pwd_append_len ) );

                                 size_t max_len_for_append = from_string< size_t >( pwd_append_len );

                                 bool append = false;

                                 if( !max_len_for_append || ( str.length( ) < max_len_for_append ) )
                                    append = true;

                                 if( append )
                                    str += password_append;
                              }

                              if( !pubkey.empty( ) )
                              {
#ifdef SSL_SUPPORT
                                 public_key pub_key( pubkey );

                                 private_key priv_key( e_key_curve_secp256k1 );

                                 string data( priv_key.encrypt_message( pub_key, str ) );

                                 data += ":" + priv_key.get_public( );

                                 clear_key( str );

                                 str = data;
#else
                                 throw runtime_error( "@password with public key crypto requires SSL support" );
#endif
                              }
                           }
                        }
                        else
                           val = from_string< int64_t >( str.substr( 0, pos ) );
                     }

                     if( !was_transform )
                     {
                        switch( op )
                        {
                           case '+':
                           val += rval;
                           break;

                           case '-':
                           val -= rval;
                           break;

                           case '*':
                           val *= rval;
                           break;

                           case '/':
                           val /= ( rval == 0 ) ? 1 : rval;
                           break;

                           case '#':
                           val = ( val % rval );
                           break;

                           case '=':
                           val = ( val == rval );
                           break;

                           case '<':
                           val = ( !or_equal ? val < rval : val <= rval );
                           break;

                           case '>':
                           val = ( !or_equal ? val > rval : val >= rval );
                           break;
                        }

                        str = to_string( val );
                     }
                  }
                  else if( val )
                     str = to_string( val );
                  else if( !handled )
                     not_replaced = true;
               }
               else
                  not_replaced = true;

               // NOTE: If was not a known function or numeric op then put back the '@' prefix.
               if( not_replaced )
                  str.insert( str.begin( ), c_env_assign_function_prefix );
            }
            else if( ( str.length( ) > 1 ) && ( str[ 0 ] == c_env_assign_fissile_prefix ) )
            {
               ostringstream osstr;

               process_fissile_commands( osstr, false,
                str.substr( 1 ), p_impl->fissile_data, p_impl->last_fissile_line,
                p_impl->last_fissile_output, p_impl->fissile_values, p_impl->use_special_fissile_character );

               str = osstr.str( );
            }
            else
               unescape( str, c_special_characters );

            if( error_message.empty( ) )
            {
               if( input_depth
                && ( assign_env_var_name != c_env_var_error )
                && ( assign_env_var_name != c_env_var_output )
                && ( assign_env_var_name != c_env_var_ciyam_fissile )
                && ( assign_env_var_name != c_env_var_ciyam_dummy_variable ) )
                  retain_prior_env_var_value( assign_env_var_name, variables_retaining, variables_prior_values );

               if( assign_env_var_name != c_env_var_ciyam_dummy_variable )
                  set_environment_variable( assign_env_var_name.c_str( ), str.c_str( ) );

               if( was_password )
                  clear_key( str );
            }

            str.erase( );
         }
         else
         {
            if( str[ 0 ] == c_quiet_command_prefix )
            {
               str.erase( 0, 1 );
               set_quiet_command( true );
            }
            else if( str[ 0 ] == c_read_input_prefix )
            {
               deque< string > prior_command_history = command_history;
               deque< size_t > prior_history_line_numbers = history_line_numbers;

               try
               {
                  size_t file_name_offset = 1;
                  bool keep_added_history = false;

                  size_t virtual_history_size = command_history.size( ) + history_offset;

                  // NOTE: If the read input prefix is repeated then each command read from the input file will
                  // be added to the history rather than adding the read input line itself as the history item.
                  if( ( str.size( ) > 1 ) && ( str[ 1 ] == c_read_input_prefix ) )
                  {
                     ++file_name_offset;

                     add_to_history = false;
                     keep_added_history = true;

#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
                     if( isatty( STDIN_FILENO ) && ( ignore_prior || ( str != prior_command ) ) )
                     {
                        prior_command = str;
                        add_history( str.c_str( ) );
                     }
#  endif
#endif
                  }

                  vector< string > new_args;

                  size_t num_new_args = setup_arguments( str.c_str( ) + file_name_offset, new_args );

                  if( num_new_args == 0 )
                     throw runtime_error( "unexpected missing file name for input" );

                  if( num_new_args > c_max_args )
                     throw runtime_error( "unexpected max. number of input args exceeded" );

                  for( vector< string >::size_type i = new_args.size( ); i < args.size( ); i++ )
                     new_args.push_back( string( ) );

                  ifstream inpf( new_args[ 0 ].c_str( ) );

                  if( !inpf )
                     throw runtime_error( "unable to open file '" + new_args[ 0 ] + "' for input" );

                  vector< bool > dummy_vector;
                  vector< size_t > dummy_lines_vector;

                  // NOTE: As one script may call another all relevant state information must be
                  // captured before and then restored after processing each script.
                  restorable< string > tmp_label( label, "" );
                  restorable< size_t > tmp_line_number( line_number, 0 );
                  restorable< string > tmp_prior_command( prior_command, "" );
                  restorable< string > tmp_prompt_prefix( prompt_prefix, "" );
                  restorable< vector< string > > tmp_args( args, new_args );
                  restorable< bool > tmp_is_reading_input( is_reading_input, true );
                  restorable< string > tmp_script_file( script_file, new_args[ 0 ] );
                  restorable< vector< bool > > tmp_completed( completed, dummy_vector );
                  restorable< vector< bool > > tmp_conditions( conditions, dummy_vector );
                  restorable< bool > tmp_executing_commands( is_executing_commands, false );
                  restorable< bool > tmp_allow_history_addition( allow_history_addition, true );
                  restorable< size_t > tmp_max_history_lines( max_history_lines, max_history_lines );
                  restorable< vector< bool > > tmp_dummy_conditions( dummy_conditions, dummy_vector );
                  restorable< vector< size_t > > tmp_lines_for_conditions( lines_for_conditions, dummy_lines_vector );

                  string next;
                  string next_command;

                  string depth_string;

                  // NOTE: The nested level value is empty
                  // for the first script executed so that
                  // is why it is set before incrementing.
                  if( input_depth )
                     depth_string = to_string( input_depth );

                  ++input_depth;

                  set_environment_variable( c_env_var_ciyam_nested_level, depth_string );

                  bool is_first = true;

                  variables_retaining.push_back( next_retaining );

                  variables_prior_values.push_back( map< string, string >( ) );

                  // NOTE: When a script begins "next_retaining" is cleared
                  // (so it will not accidentally pass on values to further
                  // input scripts).
                  next_retaining.clear( );

                  // NOTE: The lines a continued command was joined from (counted after it has run so that an error will
                  // report the line that its command began on).
                  size_t lines_joined = 0;

                  while( getline( inpf, next ) )
                  {
                     bool is_continuation = false;

                     if( !next.empty( ) )
                     {
                        remove_trailing_cr_from_text_file_line( next, is_first );

                        if( is_first )
                           is_first = false;
                     }

                     // NOTE: Leading spaces in a script only show its nesting so are removed from the first line of
                     // each command (as the lines that continue a command keep theirs). Input that is not typed has
                     // this done in "get_cmd_and_args" (so only typed input can use a leading space to keep a line
                     // out of the history).
                     if( next_command.empty( ) )
                        next.erase( 0, next.find_first_not_of( ' ' ) );

                     // NOTE: Empty lines are skipped but still counted (so errors report the correct line number).
                     if( next.empty( ) )
                     {
                        if( next_command.empty( ) )
                           ++line_number;
                        else
                           ++lines_joined;

                        continue;
                     }

                     // NOTE: A trailing backslash (which is not escaped)
                     // will be interpreted as being a line continuation.
                     string::size_type pos = next.find_last_not_of( '\\' );

                     if( ( pos != next.size( ) - 1 )
                      && ( ( next.size( ) - pos - 1 ) % 2 ) )
                     {
                        next.erase( next.size( ) - 1 );
                        is_continuation = true;
                     }

                     next_command += next;

                     // NOTE: A line that is only a continuation leaves nothing to continue (so is counted as empty).
                     if( is_continuation && next_command.empty( ) )
                        ++line_number;
                     else if( is_continuation )
                        ++lines_joined;
                     else
                     {
                        execute_command( next_command );
                        next_command.erase( );

                        line_number += lines_joined;
                        lines_joined = 0;
                     }
                  }

                  str.erase( );

                  --input_depth;

                  if( input_depth <= 1 )
                     depth_string.erase( );
                  else
                     depth_string = to_string( input_depth );

                  set_environment_variable( c_env_var_ciyam_nested_level, depth_string );

                  if( !keep_added_history )
                  {
                     size_t offset = virtual_history_size;

                     if( virtual_history_size <= history_offset )
                        offset = 0;
                     else
                        offset -= history_offset;

                     command_history.erase( command_history.begin( ) + offset, command_history.end( ) );
                     history_line_numbers.erase( history_line_numbers.begin( ) + offset, history_line_numbers.end( ) );
                  }

                  // NOTE: A script that ends in a continuation is an error (rather than its unfinished command being ignored).
                  if( !next_command.empty( ) )
                     throw runtime_error( "missing end of command continued from line #"
                      + to_string( line_number + 1 ) + " in '" + new_args[ 0 ] + "'" + error_context );

                  if( !conditions.empty( ) )
                     throw runtime_error( "missing 'endif' for conditional started at line #"
                      + to_string( lines_for_conditions.back( ) ) + " in '" + new_args[ 0 ] + "'" + error_context );

                  if( !inpf.eof( ) )
                     throw runtime_error( "unexpected error occurred whilst reading '" + new_args[ 0 ] + "'" + error_context );

                  if( !variables_retaining.empty( ) )
                     variables_retaining.pop_back( );

                  if( !variables_prior_values.empty( ) )
                  {
                     map< string, string >::const_iterator ci;

                     for( ci = variables_prior_values.back( ).begin( ); ci != variables_prior_values.back( ).end( ); ++ci )
                        set_environment_variable( ci->first, ci->second );

                     variables_prior_values.pop_back( );
                  }
               }
               catch( exception& x )
               {
                  str.erase( );

                  command_history = prior_command_history;
                  history_line_numbers = prior_history_line_numbers;

                  cout << "Error: " << x.what( ) << endl;
               }
               catch( ... )
               {
                  str.erase( );

                  command_history = prior_command_history;
                  history_line_numbers = prior_history_line_numbers;

                  cerr << "error: unexpected exception caught" << endl;
               }
            }
            else if( str[ 0 ] == c_write_output_prefix )
            {
               size_t file_name_offset = 1;
               ios::openmode output_flags = ios::out;

               // NOTE: If the write output prefix is repeated then open the output file for append.
               if( ( str.size( ) > 1 ) && ( str[ 1 ] == c_write_output_prefix ) )
               {
                  ++file_name_offset;
                  output_flags |= ios::app;
               }

               if( file_name_offset > ( str.size( ) - 1 ) )
               {
                  p_impl->output_file.close( );

                  p_std_out = &cout;
                  p_std_err = &cerr;
               }
               else
               {
                  p_impl->output_file.open( str.c_str( ) + file_name_offset, output_flags );

                  if( !p_impl->output_file )
                     throw runtime_error( "unable to open file '" + str.substr( file_name_offset ) + "' for output" );

                  p_std_out = p_std_err = &p_impl->output_file;
               }

               str.erase( );
            }
            else if( ( str[ 0 ] == c_output_command_usage ) || ( str.substr( 0, pos ) == c_help_command ) )
            {
#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
               if( add_to_history && isatty( STDIN_FILENO ) )
               {
                  if( ignore_prior || ( str != prior_command ) )
                     add_history( str.c_str( ) );
               }
#  endif
#endif
               if( !skip_command_usage )
               {
                  string wildcard_match_expr;

                  if( pos != string::npos )
                     wildcard_match_expr = str.substr( pos + 1 );

                  if( get_command_processor( ) )
                     get_command_processor( )->output_command_usage( wildcard_match_expr );

                  str.erase( );
               }

               add_to_history = false;
            }
            else if( str[ 0 ] == c_system_command_prefix )
            {
               clear_progress_output( true );

               system_command( str.c_str( ) + 1 );

               str.erase( );
            }
            else if( str[ 0 ] == c_history_command_prefix )
            {
               add_to_history = false;

               // NOTE: Use "!=" to display or "!=N" to set the max history size.
               if( ( str.size( ) > 1 ) && ( str[ 1 ] == '=' ) )
               {
                  if( str.size( ) == 2 )
                     cout << max_history_lines << '\n';
                  else
                  {
                     max_history_lines = from_string< size_t >( str.substr( 2 ) );

                     if( !max_history_lines )
                     {
                        history_offset = 0;

                        command_history.clear( );
                        history_line_numbers.clear( );
                     }

                     while( command_history.size( ) > max_history_lines )
                     {
                        ++history_offset;

                        command_history.pop_front( );
                        history_line_numbers.pop_front( );
                     }
                  }
               }
               else if( command_history.size( ) )
               {
                  if( str.size( ) > 1 )
                  {
                     if( ( str.size( ) > 2 ) && ( str[ 1 ] == c_write_output_prefix ) )
                     {
                        str.erase( 0, 1 );

                        size_t file_name_offset = 1;
                        ios::openmode output_flags = ios::out;

                        // NOTE: If the write output prefix is repeated then open the output file for append.
                        if( ( str.size( ) > 1 ) && ( str[ 1 ] == c_write_output_prefix ) )
                        {
                           ++file_name_offset;
                           output_flags = ios::app;
                        }

                        ofstream outf( str.c_str( ) + file_name_offset, output_flags );

                        if( !outf )
                           throw runtime_error( "unable to open file '" + str.substr( file_name_offset ) + "' for output" );

                        if( !command_history.empty( ) )
                        {
                           for( deque< string >::size_type i = 0; i < command_history.size( ); i++ )
                              outf << command_history[ i ] << '\n';
                        }
                     }
                     else
                     {
                        size_t offset = 1;

                        bool remove = false;

                        if( ( str.size( ) >= 2 ) && ( str[ 1 ] == '-' ) )
                        {
                           offset = 2;
                           remove = true;
                        }

                        int b = 0;
                        int e = 0;
                        int n = 0;
                        int r = 0;

                        bool is_loop = false;
                        bool is_range = false;
                        bool is_old_loop = false;

                        string::size_type pos = str.find( '#' );

                        if( pos != string::npos )
                        {
                           r = ( int )atoi( str.substr( pos + 1 ).c_str( ) );

                           if( r > command_history.size( ) )
                              r = command_history.size( );

                           is_range = true;

                           str.erase( pos );
                        }

                        if( ( str.size( ) >= 2 ) && ( str[ 1 ] == c_history_command_prefix ) )
                        {
                           if( ( str.size( ) > 2 ) && ( str[ 2 ] == '@' ) )
                           {
                              for( vector< string >::size_type i = command_history.size( ) - 1; i > 0; i-- )
                              {
                                 // NOTE: If an older loop is being re-run via history then make sure that
                                 // no history commands after that loop will be executed as a part of that.
                                 if( command_history[ i ] == str )
                                 {
                                    e = i + 1;

                                    is_old_loop = true;
                                 }
                                 else if( command_history[ i ] == str.substr( 2 ) )
                                 {
                                    b = i + 1;

                                    is_loop = true;

                                    // NOTE: Unlike normal history commands loops
                                    // are included in the history to allow these
                                    // to be nested.
                                    if( !is_executing_commands )
                                    {
                                       if( !max_history_lines
                                        || ( command_history.size( ) >= max_history_lines ) )
                                          throw runtime_error( "insufficient command history for '" + str + "'" );

                                       command_history.push_back( str_for_history );
                                       history_line_numbers.push_back( line_number );
                                    }

                                    break;
                                 }
                              }

                              if( !is_loop )
                                 throw runtime_error( "command '" + str.substr( 2 ) + "' not found in history" );
                           }
                           else if( ( str.size( ) == 3 ) && ( str[ 2 ] == '-' ) )
                           {
                              remove = true;

                              if( !is_range )
                                 n = command_history.size( );
                           }
                           else
                              n = ( int )command_history.size( );
                        }
                        else
                        {
                           if( offset >= str.length( ) )
                              n = ( ( !remove || is_range ) ? 0 : command_history.size( ) ); // i.e. treat !- the same as !!-
                           else
                              n = atoi( str.substr( offset ).c_str( ) );
                        }

                        if( ( n < 0 ) || ( n > ( int )( command_history.size( ) ) ) )
                           throw runtime_error( "command #" + str.substr( 1 ) + " is invalid" );

                        if( is_range )
                        {
                           if( n > 0 )
                              b = n - 1;
                           else if( r > 0 )
                              b = command_history.size( ) - r;

                           n = 0;

                           if( r > 0 )
                              e = b + r;
                           else
                              e = command_history.size( );
                        }

                        if( ( e == 0 ) || ( e > command_history.size( ) ) )
                           e = command_history.size( );

                        if( !remove )
                        {
                           restorable< size_t > tmp_line_number( line_number, line_number );

                           restorable< bool > tmp_executing_commands( is_executing_commands, true );
                           restorable< bool > tmp_allow_history_addition( allow_history_addition, false );

                           unique_ptr< restorable< bool > > up_tmp_is_skipping_to_label;

                           // NOTE: If an existing loop is being replayed then make sure that once it has been completed no further
                           // skipping will take place (otherwise the console could effectively end up "stuck" waiting for a label).
                           if( is_old_loop )
                              up_tmp_is_skipping_to_label.reset( new restorable< bool >( is_skipping_to_label, is_skipping_to_label ) );

                           if( n > 0 )
                           {
                              line_number = history_line_numbers[ n - 1 ];
                              execute_command( command_history[ n - 1 ] );
                           }
                           else
                           {
                              // NOTE: Rather than call "execute_command" for the actual loop will simply keep on
                              // executing each of the commands within the loop until it is skipping past the end
                              // of it (otherwise a large loop could cause a stack overflow to occur).
                              do
                              {
                                 for( vector< string >::size_type i = b; i < e; i++ )
                                 {
                                    if( is_loop && ( i == e - 1 ) )
                                    {
                                       if( is_skipping_to_label )
                                          is_loop = false;
                                    }
                                    else
                                    {
                                       line_number = history_line_numbers[ i ];
                                       execute_command( command_history[ i ] );
                                    }
                                 }
                              } while( is_loop );
                           }
                        }
                        else
                        {
                           if( n == 0 )
                           {
                              if( !is_range )
                              {
                                 history_offset = 0;

                                 command_history.clear( );
                                 history_line_numbers.clear( );
                              }
                              else
                              {
                                 command_history.erase( command_history.begin( ) + b, command_history.begin( ) + e );
                                 history_line_numbers.erase( history_line_numbers.begin( ) + b, history_line_numbers.begin( ) + e );
                              }
                           }
                           else
                           {
                              command_history.erase( command_history.begin( ) + ( n - 1 ) );
                              history_line_numbers.erase( history_line_numbers.begin( ) + ( n - 1 ) );
                           }
                        }
                     }
                  }
                  else
                  {
                     for( vector< string >::size_type i = 0; i < command_history.size( ); i++ )
                        cout << ( i + 1 ) << '\t' << command_history[ i ] << '\n';
                  }
               }
               else
                  cout << "(no history is available)\n";

               str.erase( );
            }
            else if( str[ 0 ] == c_comment_command_prefix )
            {
               clear_key( str );

               str.erase( );
            }
            else if( str [ 0 ] == c_special_command_prefix )
            {
               str.erase( 0, 1 );

               // NOTE: The "special" command prefix is only
               // intended for interactive usage in order to
               // clear and/or add to "readline" history.

               bool keep_existing = false;

               // NOTE: As it would make no sense to begin
               // the line with a backspace this character
               // (if immediately follows the prefix) will
               // instead stop the readline history clear.
               if( !str.empty( ) && ( str[ 0 ] == '\b' ) )
               {
                  str.erase( 0, 1 );

                  keep_existing = true;
               }

#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
               if( isatty( STDIN_FILENO ) )
               {
                  if( !keep_existing )
                     clear_history( );

                  if( !str.empty( ) )
                  {
                     add_history( str.c_str( ) );

                     if( keep_existing )
                        cout << "(appended to history)\n";
                     else
                        cout << "(retained as history)\n";
                  }
               }
#  endif
#endif
               clear_key( str );

               str.erase( );
            }
            else if( str[ 0 ] == c_envcond_command_prefix )
            {
               size_t pos = 0;

               for( size_t i = 1; i < str.length( ); i++ )
               {
                  if( str[ i ] != ' ' )
                  {
                     pos = i;

                     break;
                  }
               }

               if( pos == 0 )
                  throw runtime_error( "invalid conditional expression '" + str + "'" + error_context );

               string expression( str.substr( pos ) );

               if( !expression.empty( ) )
               {
                  string::size_type pos = expression.find( ' ' );

                  string token = expression.substr( 0, pos );

                  string symbol;

                  if( pos != string::npos )
                  {
                     symbol = expression.substr( pos + 1 );

                     // NOTE: A symbol is considered as being undefined
                     // if it is just empty quotes.
                     if( symbol == "\"\"" )
                        symbol.erase( );
                  }

                  // NOTE: If currently within an inactive conditional section
                  // then ignore 'skip', 'vars', 'depth' and 'label' commands.
                  if( !conditions.empty( )
                   && ( !conditions.back( ) || !dummy_conditions.empty( ) )
                   && ( ( token == c_envcond_command_skip ) || ( token == c_envcond_command_retain )
                   || ( token == c_envcond_command_depth ) || ( token == c_envcond_command_label ) ) )
                     token.erase( );

                  // NOTE: This first condition must take place before the next
                  // one in order for skipping to label to operate as expected.
                  if( !token.empty( ) && ( token[ 0 ] == ':' ) )
                  {
                     if( is_skipping_to_label
                      && ( token.substr( 1 ) == label ) )
                     {
                        label.erase( );

                        is_skipping_to_label = false;
                     }
                  }
                  else if( token.empty( ) || is_skipping_to_label )
                     ; // i.e. do nothing
                  else if( token == c_envcond_brace_lft )
                  {
                     if( dummy_conditions.empty( ) )
                     {
                        bool okay = false;

                        string last_token;

                        if( !last_command.empty( )
                         && ( last_command[ 0 ] == c_envcond_command_prefix ) )
                        {
                           last_token = last_command.substr( 1 );

                           string::size_type pos = last_token.find( ' ' );

                           if( pos != string::npos )
                              last_token.erase( pos );

                           if( ( last_token == c_envcond_command_if )
                            || ( last_token == c_envcond_command_elif )
                            || ( last_token == c_envcond_command_else )
                            || ( last_token == c_envcond_command_ifeq )
                            || ( last_token == c_envcond_command_ifdef )
                            || ( last_token == c_envcond_command_ifneq )
                            || ( last_token == c_envcond_command_ifndef ) )
                              okay = true;
                        }

                        if( !has_block.empty( ) )
                        {
                           if( has_block.back( ) )
                           {
                              if( ( last_token != c_envcond_command_elif )
                               && ( last_token != c_envcond_command_else ) )
                                 okay = false;
                           }
                           else
                              has_block.back( ) = true;
                        }

                        if( !okay )
                           error_message = "unexpected missing condition before block start";
                     }
                  }
                  else if( token == c_envcond_brace_rgt )
                  {
                     if( dummy_conditions.empty( ) )
                     {
                        bool okay = false;

                        if( !has_block.empty( ) && has_block.back( ) )
                           okay = true;

                        if( !last_command.empty( ) && ( last_command[ 0 ] == c_envcond_command_prefix ) )
                        {
                           if( last_command.substr( 1 ) == c_envcond_brace_rgt )
                              okay = false;
                        }

                        if( !okay )
                           error_message = "unexpected conditional block finish";
                     }
                  }
                  else if( token == c_envcond_command_if )
                  {
                     if( !conditions.empty( ) && !conditions.back( ) )
                        dummy_conditions.push_back( 0 );
                     else
                     {
                        vector< string > cond_args;

                        size_t num_args = setup_arguments( symbol, cond_args );

                        if( num_args != 3 )
                           throw runtime_error( "unexpected num_args != 3 for 'if' expression" + error_context );

                        string op( cond_args[ 1 ] );
                        string lhs( cond_args[ 0 ] );
                        string rhs( cond_args[ 2 ] );

                        bool val = false;
                        bool numeric = false;

                        int64_t lhs_num = 0;
                        int64_t rhs_num = 0;

                        // NOTE: Numeric ops are prefixed with "#"
                        // with the values being treated as signed
                        // integers.
                        if( !op.empty( ) && ( op[ 0 ] == '#' ) )
                        {
                           numeric = true;
                           op.erase( 0, 1 );

                           lhs_num = from_string< int64_t >( lhs );
                           rhs_num = from_string< int64_t >( rhs );
                        }

                        // NOTE: For logical operations with strings
                        // is "false" only when the string is empty.
                        if( !numeric )
                        {
                           lhs_num = !lhs.empty( );
                           rhs_num = !rhs.empty( );
                        }

                        if( op == c_op_eq )
                           val = ( !numeric ? ( lhs == rhs ) : ( lhs_num == rhs_num ) );
                        else if( op == c_op_gt )
                           val = ( !numeric ? ( lhs > rhs ) : ( lhs_num > rhs_num ) );
                        else if( op == c_op_lt )
                           val = ( !numeric ? ( lhs < rhs ) : ( lhs_num < rhs_num ) );
                        else if( op == c_op_or )
                           val = ( lhs_num || rhs_num );
                        else if( op == c_op_and )
                           val = ( lhs_num && rhs_num );
                        else if( op == c_op_neq )
                           val = ( !numeric ? ( lhs != rhs ) : ( lhs_num != rhs_num ) );
                        else if( op == c_op_gteq )
                           val = ( !numeric ? ( lhs >= rhs ) : ( lhs_num >= rhs_num ) );
                        else if( op == c_op_lteq )
                           val = ( !numeric ? ( lhs <= rhs ) : ( lhs_num <= rhs_num ) );
                        else
                           throw runtime_error( "unknown op '" + op + " for 'if' expression" + error_context );

                        completed.push_back( false );
                        has_block.push_back( false );

                        conditions.push_back( val );
                        has_matched.push_back( val );

                        lines_for_conditions.push_back( line_number );
                     }
                  }
                  else if( token == c_envcond_command_ifeq )
                  {
                     if( !conditions.empty( ) && !conditions.back( ) )
                        dummy_conditions.push_back( 0 );
                     else
                     {
                        vector< string > cond_args;

                        size_t num_args = setup_arguments( symbol, cond_args );

                        if( num_args != 2 )
                           throw runtime_error( "unexpected num_args != 2 for 'ifeq' expression" + error_context );

                        bool val = ( cond_args[ 0 ] == cond_args[ 1 ] );

                        completed.push_back( false );
                        has_block.push_back( false );

                        conditions.push_back( val );
                        has_matched.push_back( val );

                        lines_for_conditions.push_back( line_number );
                     }
                  }
                  else if( token == c_envcond_command_elif )
                  {
                     if( dummy_conditions.empty( ) )
                     {
                        if( conditions.empty( ) || completed.back( ) )
                           throw runtime_error( "no matching 'if' found for 'elif' expression" + error_context );

                        if( !has_block.empty( ) && has_block.back( ) )
                        {
                           bool okay = false;

                           if( !last_command.empty( )
                            && ( last_command[ 0 ] == c_envcond_command_prefix ) )
                           {
                              if( last_command.substr( 1 ) == c_envcond_brace_rgt )
                                 okay = true;
                           }

                           if( !okay )
                           {
                              has_block.back( ) = false;

                              error_message = "unexpected non-endblock found before 'elif'";
                           }
                        }

                        if( conditions.back( ) )
                        {
                           has_block.pop_back( );
                           has_block.push_back( false );

                           conditions.pop_back( );
                           conditions.push_back( false );
                        }
                        else if( !has_matched.back( ) )
                        {
                           vector< string > cond_args;

                           size_t num_args = setup_arguments( symbol, cond_args );

                           if( num_args != 3 )
                              throw runtime_error( "unexpected num_args != 3 for 'elif' expression" + error_context );

                           string op( cond_args[ 1 ] );
                           string lhs( cond_args[ 0 ] );
                           string rhs( cond_args[ 2 ] );

                           bool val = false;
                           bool numeric = false;

                           int64_t lhs_num = 0;
                           int64_t rhs_num = 0;

                           if( !op.empty( ) && ( op[ 0 ] == '#' ) )
                           {
                              numeric = true;
                              op.erase( 0, 1 );

                              lhs_num = from_string< int64_t >( lhs );
                              rhs_num = from_string< int64_t >( rhs );
                           }

                           // NOTE: For logical operations with strings
                           // is "false" only when the string is empty.
                           if( !numeric )
                           {
                              lhs_num = !lhs.empty( );
                              rhs_num = !rhs.empty( );
                           }

                           if( op == c_op_eq )
                              val = ( !numeric ? ( lhs == rhs ) : ( lhs_num == rhs_num ) );
                           else if( op == c_op_gt )
                              val = ( !numeric ? ( lhs > rhs ) : ( lhs_num > rhs_num ) );
                           else if( op == c_op_lt )
                              val = ( !numeric ? ( lhs < rhs ) : ( lhs_num < rhs_num ) );
                           else if( op == c_op_or )
                              val = ( lhs_num || rhs_num );
                           else if( op == c_op_and )
                              val = ( lhs_num && rhs_num );
                           else if( op == c_op_neq )
                              val = ( !numeric ? ( lhs != rhs ) : ( lhs_num != rhs_num ) );
                           else if( op == c_op_gteq )
                              val = ( !numeric ? ( lhs >= rhs ) : ( lhs_num >= rhs_num ) );
                           else if( op == c_op_lteq )
                              val = ( !numeric ? ( lhs <= rhs ) : ( lhs_num <= rhs_num ) );
                           else
                              throw runtime_error( "unknown op '" + op + " for 'elif' expression" + error_context );

                           has_block.pop_back( );
                           has_block.push_back( false );

                           conditions.pop_back( );
                           conditions.push_back( val );

                           has_matched.pop_back( );
                           has_matched.push_back( val );
                        }
                     }
                  }
                  else if( token == c_envcond_command_else )
                  {
                     if( !symbol.empty( ) )
                        throw runtime_error( "invalid 'else' expression" + error_context );

                     if( dummy_conditions.empty( ) )
                     {
                        if( conditions.empty( ) || completed.back( ) )
                           throw runtime_error( "no matching 'if' found for 'else' expression" + error_context );

                        if( !has_block.empty( ) && has_block.back( ) )
                        {
                           bool okay = false;

                           if( !last_command.empty( )
                            && ( last_command[ 0 ] == c_envcond_command_prefix ) )
                           {
                              if( last_command.substr( 1 ) == c_envcond_brace_rgt )
                                 okay = true;
                           }

                           if( !okay )
                           {
                              has_block.back( ) = false;

                              error_message = "unexpected non-endblock found before 'else'";
                           }
                        }

                        bool val = ( conditions.back( ) || has_matched.back( ) );

                        completed.back( ) = true;
                        has_block.back( ) = false;

                        conditions.pop_back( );
                        conditions.push_back( !val );
                     }
                  }
                  else if( token == c_envcond_command_skip )
                  {
                     if( !label.empty( ) )
                        is_skipping_to_label = true;
                  }
                  else if( token == c_envcond_command_depth )
                  {
                     cout << "depth is " << conditions.size( ) << " at line #" << line_number;

                     if( !symbol.empty( ) )
                        cout << ' ' << symbol;

                     cout << endl;
                  }
                  else if( token == c_envcond_command_endif )
                  {
                     bool pop_cond = true;

                     if( !dummy_conditions.empty( ) )
                     {
                        pop_cond = false;

                        dummy_conditions.pop_back( );
                     }

                     if( pop_cond )
                     {
                        if( conditions.empty( ) )
                           throw runtime_error( "no matching 'if' found for 'endif' expression" + error_context );

                        if( !has_block.empty( ) && has_block.back( ) )
                        {
                           bool okay = false;

                           if( !last_command.empty( )
                            && ( last_command[ 0 ] == c_envcond_command_prefix ) )
                           {
                              if( last_command.substr( 1 ) == c_envcond_brace_rgt )
                                 okay = true;
                           }

                           if( !okay )
                           {
                              has_block.back( ) = false;

                              error_message = "unexpected non-endblock found before 'endif'";
                           }
                        }

                        completed.pop_back( );
                        has_block.pop_back( );

                        conditions.pop_back( );
                        has_matched.pop_back( );

                        lines_for_conditions.pop_back( );
                     }
                  }
                  else if( token == c_envcond_command_ifdef )
                  {
                     if( !conditions.empty( ) && !conditions.back( ) )
                        dummy_conditions.push_back( 0 );
                     else
                     {
                        bool val = !symbol.empty( );

                        completed.push_back( false );
                        has_block.push_back( false );

                        conditions.push_back( val );
                        has_matched.push_back( val );

                        lines_for_conditions.push_back( line_number );
                     }
                  }
                  else if( token == c_envcond_command_ifneq )
                  {
                     if( !conditions.empty( ) && !conditions.back( ) )
                        dummy_conditions.push_back( 0 );
                     else
                     {
                        vector< string > cond_args;

                        size_t num_args = setup_arguments( symbol, cond_args );

                        if( num_args != 2 )
                           throw runtime_error( "unexpected num_args != 2 for 'ifneq' expression" + error_context );

                        bool val = ( cond_args[ 0 ] != cond_args[ 1 ] );

                        completed.push_back( false );
                        has_block.push_back( false );

                        conditions.push_back( val );
                        has_matched.push_back( val );

                        lines_for_conditions.push_back( line_number );
                     }
                  }
                  else if( token == c_envcond_command_label )
                  {
                     if( !symbol.empty( ) )
                        label = symbol;
                     else
                        cout << label << '\n';
                  }
                  else if( token == c_envcond_command_ifndef )
                  {
                     if( !conditions.empty( ) && !conditions.back( ) )
                        dummy_conditions.push_back( 0 );
                     else
                     {
                        bool val = symbol.empty( );

                        completed.push_back( false );
                        has_block.push_back( false );

                        conditions.push_back( val );
                        has_matched.push_back( val );

                        lines_for_conditions.push_back( line_number );
                     }
                  }
                  else if( token == c_envcond_command_retain )
                  {
                     if( symbol.empty( ) )
                     {
                        if( !variables_retaining.empty( ) )
                        {
                           set< string >::const_iterator i;

                           for( i = variables_retaining.back( ).begin( ); i != variables_retaining.back( ).end( ); ++i )
                              cout << *i << endl;
                        }
                     }
                     else
                     {
                        split( symbol, next_retaining );

                        // NOTE: If retaining all then remove any specifics.
                        if( next_retaining.count( c_retain_all ) )
                        {
                           next_retaining.clear( );
                           next_retaining.insert( c_retain_all );
                        }
                     }
                  }
                  else
                     throw runtime_error( "invalid conditional expression '" + str + "'" + error_context );
               }

               str.erase( );
            }
            else if( str[ 0 ] == c_forget_command_prefix )
            {
               str.erase( 0, 1 );

               str_for_history.erase( );

               if( str.empty( ) )
                  ignore_prior = false;
            }
            else if( str[ 0 ] == c_ignore_command_prefix )
            {
               str.erase( 0, 1 );

               str_for_history = str;

               if( str.empty( ) )
                  ignore_prior = true;
               else
                  prior_command.erase( );
            }
            else if( str[ 0 ] == c_message_command_prefix )
            {
               if( ( str.size( ) == 1 ) || ( str[ 1 ] != c_message_command_prefix ) )
                  handle_command_response( unescaped( str.substr( 1 ), c_special_characters ) );
               else if( !has_option_no_progress( ) )
                  handle_progress_message( unescaped( str.substr( 2 ), c_special_characters ) );

               str.erase( );
            }
            else if( str[ 0 ] == c_pause_message_command_prefix )
            {
               if( !has_option_no_pause( ) )
               {
                  string msg( c_message_press_any_key );

                  size_t num_seconds = 0;

                  bool num_was_explicit = false;

                  // NOTE: Use "^X=Message" to wait for either a
                  // key press or for X seconds to have elapsed.
                  if( str.length( ) > 1 )
                  {
                     msg = str.substr( 1 );

                     string::size_type pos = msg.find_first_not_of( "0123456789" );

                     if( ( pos != string::npos ) && ( msg[ pos ] == '=' ) )
                     {
                        num_seconds = from_string< size_t >( msg.substr( 0, pos ) );

                        msg.erase( 0, pos + 1 );

                        num_was_explicit = true;
                     }
                  }

                  str.erase( );

                  clear_progress_output( false );

                  // NOTE: If no explicit (or zero value) seconds was found then
                  // will use the CIYAM_PAUSE_SECONDS value (if present) instead.
                  if( !num_seconds )
                     num_seconds = from_string< size_t >( get_environment_variable( c_env_var_ciyam_pause_seconds ) );

                  if( !num_seconds )
                     get_char( msg.c_str( ) );
                  else
                  {
                     if( msg.empty( ) )
                        msg = c_message_press_any_key_or_wait;

                     cout << msg;

                     if( !num_was_explicit )
                        cout.flush( );

                     set_environment_variable( c_env_var_ciyam_key_pressed, "" );

                     while( num_seconds )
                     {
                        string extra( ' ' + to_string( num_seconds ) + 's' );

                        string extra_bs( extra.length( ), '\b' );

                        if( num_was_explicit )
                        {
                           cout << extra;
                           cout.flush( );
                        }

                        --num_seconds;

                        char ch;

                        if( has_any_key( true, 1000, &ch ) )
                        {
                           num_seconds = 0;

                           // NOTE: Set CIYAM_KEY_PRESSED for usage in application protocol scripts.
                           set_environment_variable( c_env_var_ciyam_key_pressed, string( 1, ch ) );
                        }

                        if( num_was_explicit )
                           cout << extra_bs << string( extra.length( ), ' ' ) << extra_bs;
                     }
                  }

                  cout << '\r' << string( msg.length( )
                   + prompt_prefix.length( ) + CONST_LENGTH( c_command_prompt ), ' ' ) << '\r';
               }
               else
                  str.erase( );
            }
         }
      }

      if( !str_for_history.empty( ) )
      {
         if( str_for_history[ 0 ] != c_comment_command_prefix )
            last_command = str_for_history;

         if( add_to_history )
         {
#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
            if( !is_reading_input && isatty( STDIN_FILENO ) )
            {
               if( !ignore_prior && ( str_for_history == prior_command ) )
                  str_for_history.erase( );
               else
                  add_history( str_for_history.c_str( ) );
            }
#  endif
#endif
            if( max_history_lines && !str_for_history.empty( ) )
            {
               command_history.push_back( str_for_history );
               history_line_numbers.push_back( line_number );
            }

            if( !ignore_prior && !is_reading_input && !str_for_history.empty( ) )
               prior_command = str_for_history;
         }

         if( !error_message.empty( ) )
            throw runtime_error( error_message + error_context );
      }

      if( !max_history_lines )
      {
         history_offset = 0;

         command_history.clear( );
         history_line_numbers.clear( );
      }
      else
      {
         while( command_history.size( ) > max_history_lines )
         {
            ++history_offset;

            command_history.pop_front( );
            history_line_numbers.pop_front( );
         }
      }
   }
}

bool console_command_handler::is_special_command( const string& cmd_and_args )
{
   if( !cmd_and_args.empty( ) && cmd_and_args[ 0 ] == '*' )
      return true;
   else
      return false;
}

void console_command_handler::handle_special_command( const string& cmd_and_args )
{
   if( !cmd_and_args.empty( ) )
   {
      process_fissile_commands( cout, true,
       cmd_and_args.substr( 1 ), p_impl->fissile_data, p_impl->last_fissile_line,
       p_impl->last_fissile_output, p_impl->fissile_values, p_impl->use_special_fissile_character );

      bool skip_repeated = false;

#ifdef __GNUG__
#  ifdef RDLINE_SUPPORT
      if( !is_reading_input && isatty( STDIN_FILENO ) )
      {
         if( !ignore_prior
          && ( !command_history.empty( ) && ( cmd_and_args == command_history.back( ) ) ) )
            skip_repeated = true;
         else
            add_history( cmd_and_args.c_str( ) );
      }
#  endif
#endif

      if( !skip_repeated )
      {
         command_history.push_back( cmd_and_args );
         history_line_numbers.push_back( line_number );

         if( command_history.size( ) > max_history_lines )
         {
            command_history.pop_front( );
            history_line_numbers.pop_front( );
         }
      }
   }
}

void console_command_handler::handle_unknown_command( const string& command, const string& cmd_and_args )
{
   ( void )cmd_and_args;

   if( handling_startup_options )
      throw runtime_error( "unknown option '" + command + "'" );

   cout << "unknown command '" << command << "'" << endl;
}

void console_command_handler::handle_invalid_command( const command_parser&, const string& cmd_and_args )
{
   if( handling_startup_options )
      throw runtime_error( "invalid option usage '" + cmd_and_args + "'" );

   cout << "invalid command usage '" << cmd_and_args << "'" << endl;
}

void console_command_handler::handle_command_response( const string& response, bool is_special )
{
   if( !is_special || has_option( c_cmd_no_stderr ) )
   {
      clear_progress_output( true );

      if( response.find( c_up_one_prefix ) != 0 )
         *p_std_out << response << endl;
      else
      {
         string extra;

         if( ansi_console_support( ) )
            extra = c_ansi_esc_up_one_line;

         *p_std_out << extra << response.substr( CONST_LENGTH( c_up_one_prefix ) ) << endl;
      }
   }
   else
      *p_std_err << response << endl;
}

void console_command_handler::handle_progress_message( const string& message )
{
   if( !has_environment_variable( c_env_var_ciyam_no_progress ) )
   {
      string prefix( get_environment_variable( c_env_var_progress_prefix ) );

      bool single_character_message = ( message.length( ) == 1 );

      // NOTE: If single character message is a space then skips
      // output and instead clears any existing progress output.
      if( single_character_message && ( message[ 0 ] == ' ' ) )
         clear_progress_output( false );
      else
      {
         if( !single_character_message )
            clear_progress_output( false );

         if( has_option( c_cmd_monitor ) )
            put_line( prefix + message, !single_character_message );
         else
         {
            *p_std_out << prefix << message;

            p_std_out->flush( );
         }

         if( !prefix.empty( ) )
            had_progress_prefix = true;

         if( single_character_message )
            ++progress_output_count;
         else
            progress_output_count = message.length( );
      }

      set_environment_variable( c_env_var_progress_prefix, "" );
   }
}

void console_command_handler::handle_extraneous_custom_option( const string& option )
{
   throw runtime_error( "unexpected argument '" + option + "'" );
}

bool console_command_processor::is_still_processing( )
{
   return bool( cin );
}

void console_command_processor::get_cmd_and_args( string& cmd_and_args )
{
   string prompt;

   if( !get_is_continuation( ) && !handler.has_option( c_cmd_no_prompt ) )
   {
      prompt = string( c_command_prompt );

      string prefix( handler.get_option_value( c_prompt_prefix_option ) );

      if( !prefix.empty( ) )
         prompt.insert( 1, prefix );
   }

   get_line( cmd_and_args, prompt.c_str( ) );

#ifdef __GNUG__
   // NOTE: Input that is not typed is read in the same way as a script run with "<" (so either way a script can be used).
   if( !isatty( STDIN_FILENO ) && cin )
   {
      // NOTE: Lines are counted from the first line of input (and not from any commands a program ran before it).
      if( is_first )
         handler.line_number = 0;

      remove_trailing_cr_from_text_file_line( cmd_and_args, is_first );

      is_first = false;

      // NOTE: The lines a continued command was joined from are counted when the next command begins (so that an error
      // will report the line that its command began on).
      if( get_is_continuation( ) )
      {
         // NOTE: Empty lines within a continued command are skipped (so do not end it).
         while( cmd_and_args.empty( ) && cin )
         {
            ++lines_joined;

            get_line( cmd_and_args, prompt.c_str( ) );

            remove_trailing_cr_from_text_file_line( cmd_and_args );
         }

         ++lines_joined;
      }
      else
      {
         handler.line_number += lines_joined;
         lines_joined = 0;

         // NOTE: Leading spaces only show the nesting so are removed from the first line of each command (as the lines
         // that continue a command keep theirs).
         cmd_and_args.erase( 0, cmd_and_args.find_first_not_of( ' ' ) );

         // NOTE: Empty lines are skipped but still counted (so errors report the correct line number).
         if( cmd_and_args.empty( ) )
            ++handler.line_number;

         // NOTE: A line that is only a continuation leaves nothing to continue (so is counted as empty).
         if( cmd_and_args == "\\" )
            ++lines_joined;
      }
   }

   // NOTE: Input that is not typed which ends in a continuation is an error (as it is for a script run with "<") rather than
   // its unfinished command being run - a continuation is given back so that the command is left unfinished as input ends.
   if( !isatty( STDIN_FILENO ) && !cin && get_is_continuation( ) )
   {
      cout << "Error: missing end of command continued from line #" << ( handler.line_number + 1 ) << endl;

      cmd_and_args = "\\";
   }
#endif
}

void console_command_processor::output_command_usage( const string& wildcard_match_expr ) const
{
   bool is_minimal = false;

   if( !wildcard_match_expr.empty( )
    && ( wildcard_match_expr[ 0 ] == '!' ) )
      is_minimal = true;

   if( !is_minimal )
   {
      cout << "\ncommands:";

      if( !wildcard_match_expr.empty( ) )
         cout << " " << wildcard_match_expr;

      cout << "\n=========\n";
   }

   cout << get_usage_for_commands( wildcard_match_expr );
}

startup_command_processor::startup_command_processor( console_command_handler& handler,
 fp_get_app_info_string get_app_info_string_func, int argc, char* argv[ ] )
 : command_processor( handler ),
 handler( handler ),
 get_app_info_string_func( get_app_info_string_func )
{
   int i;

   for( i = 1; i < argc; i++ )
   {
      if( ( argv[ i ][ 0 ] == c_option_prefix )
       || ( string( argv[ i ] ) == string( 1, c_output_command_usage ) ) )
         args.push_back( argv[ i ] );
      else
         break;
   }

   while( i < argc )
      extra_args.push_back( argv[ i++ ] );

   handler.set_handling_startup_options( true );

   using_standard_console_options = false;
}

startup_command_processor::startup_command_processor( console_command_handler& handler,
 fp_get_app_info_string get_app_info_string_func, size_t group_num, int argc, char* argv[ ] )
 : command_processor( handler ),
 handler( handler ),
 get_app_info_string_func( get_app_info_string_func )
{
   int i;

   for( i = 1; i < argc; i++ )
   {
      if( ( argv[ i ][ 0 ] == c_option_prefix )
       || ( string( argv[ i ] ) == string( 1, c_output_command_usage ) ) )
         args.push_back( argv[ i ] );
      else
         break;
   }

   while( i < argc )
      extra_args.push_back( argv[ i++ ] );

   handler.set_handling_startup_options( true );

   handler.add_commands( group_num,
    startup_command_functor_factory, ARRAY_PTR_AND_SIZE( startup_command_definitions ) );

   using_standard_console_options = true;
}

startup_command_processor::~startup_command_processor( )
{
   if( using_standard_console_options )
      handler.remove_commands( ARRAY_PTR_AND_SIZE( startup_command_definitions ) );

   handler.set_handling_startup_options( false );
}

void startup_command_processor::get_cmd_and_args( string& cmd_and_args )
{
   string next( args.back( ) );

   size_t pos = next.find( '=' );

   if( pos != string::npos )
      next[ pos ] = ' ';

   args.pop_back( );

   cmd_and_args = next;
}

void startup_command_processor::output_command_usage( const string& wildcard_match_expr ) const
{
   cout << ( *get_app_info_string_func )( e_app_info_request_title_and_version ) << '\n' << endl;

   cout << "Usage: " << ( *get_app_info_string_func )( e_app_info_request_title )
    << " [" << c_option_prefix << "<option> or " << c_option_prefix << c_option_prefix << "<option> [...]]";

   if( !handler.get_custom_startup_options_usage( ).empty( ) )
      cout << ' ' << handler.get_custom_startup_options_usage( );

   cout << "\n\nWhere each <option> can be one of the following (in any order):\n\n";

   cout << get_usage_for_commands( wildcard_match_expr, '=' );

   exit( 0 );
}

void startup_command_processor::finalise_command_processing( )
{
   size_t num( min( extra_args.size( ), handler.get_num_custom_startup_options( ) ) );

   for( size_t i = 0; i < num; i++ )
      handler.process_custom_startup_option( i, extra_args[ i ] );

   for( size_t i = num; i < extra_args.size( ); i++ )
      handler.handle_extraneous_custom_option( extra_args[ i ] );
}
